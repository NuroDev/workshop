import { dispatch } from '@flue/runtime';
import type {
	CloudflareAgentLike,
	GeneratedDurableObjectClass,
} from '@flue/runtime/cloudflare';
import * as v from 'valibot';

import { Factory } from './agents/factory.agent';
import { uploadReproduction } from './artifacts';
import {
	getObjectName,
	type Classification,
	type FactoryEvent,
	type FactoryState,
	type Fix,
	type Job,
	type Reproduction,
	type ReproductionArtifact,
} from './contracts';
import { GitHubError, JobError } from './errors';
import {
	createGitHub,
	getBotLogin,
	getComments,
	getConfig,
	getLabels,
	hasWriteAccess,
	requestGitHub,
} from './github';
import { createFixPreview, readPreview } from './preview';
import { destroyJobSandbox, digest } from './sandbox';
import {
	ClassificationSchema,
	EventSchema,
	FixSchema,
	ReproductionSchema,
} from './schemas/contracts';
import {
	CommentIdSchema,
	IssueSchema,
	RepositorySchema,
	ShaSchema,
	UnknownSchema,
} from './schemas/github';
import { SUMMARY_MARKER, renderSummary } from './utils/summary';

const JOB_TIMEOUT = 16 * 60_000;

async function prepareJob(event: FactoryEvent): Promise<Job | null> {
	const github = await createGitHub(event);
	const repository = await requestGitHub(github, RepositorySchema, {
		url: '/repos/{owner}/{repo}',
	});
	if (repository.id !== event.repositoryId) {
		throw new JobError({ message: 'Repository identity changed.' });
	}

	const config = await getConfig(github, repository.default_branch);
	if (!config) return null;

	if (
		event.actor &&
		(!config.commands.enabled || !(await hasWriteAccess(github, event.actor)))
	) {
		return null;
	}

	if (event.action !== 'review' && !config.issues.enabled) return null;

	if (event.action === 'review' && !config.pullRequests.enabled) return null;

	if (
		event.action === 'reproduce' &&
		(!config.issues.reproduction.enabled || !event.actor)
	) {
		return null;
	}

	if (
		event.action === 'preview' &&
		(!config.issues.reproduction.enabled ||
			!config.issues.fix.enabled ||
			!event.actor)
	) {
		return null;
	}

	const issue = await requestGitHub(github, IssueSchema, {
		url: `/repos/{owner}/{repo}/issues/${event.number}`,
	});
	if (issue.state !== 'open' || (event.action !== 'review' && issue.pull_request)) {
		return null;
	}

	const commit = await requestGitHub(github, ShaSchema, {
		url: `/repos/{owner}/{repo}/commits/${encodeURIComponent(repository.default_branch)}`,
	});
	return {
		...event,
		baseSha: commit.sha,
		body: issue.body ?? '',
		config,
		defaultBranch: repository.default_branch,
		fingerprint: await digest(JSON.stringify([issue.title, issue.body ?? ''])),
		startedAt: Date.now(),
		title: issue.title,
	};
}

// Flue generates the DO class; its base hook adds these RPCs to that same object.
// Inference preserves the extension's public RPC method types.
/** Add issue coordination and summary RPCs to Flue's own Durable Object. */
/* oxlint-disable typescript/explicit-function-return-type */
export function extendFactory(
	Base: GeneratedDurableObjectClass<CloudflareAgentLike, Env>,
) {
	return class extends Base {
		private serial: Promise<unknown> = Promise.resolve();

		private exclusive<T>(operation: (state: FactoryState) => Promise<T>): Promise<T> {
			const result = this.serial.then(async () => operation(await this.load()));
			this.serial = result.catch(() => undefined);
			return result;
		}

		private async load(): Promise<FactoryState> {
			const state = await this.ctx.storage.get<FactoryState>('factory');
			return state ?? { queue: [], seen: [] };
		}

		private async save(state: FactoryState): Promise<void> {
			await this.ctx.storage.put('factory', state);
		}

		async ingest(input: FactoryEvent): Promise<void> {
			const event = v.parse(EventSchema, input);
			await this.exclusive(async (state) => {
				await this.schedule(0, 'drain');
				if (state.seen.includes(event.delivery)) return;
				if (state.queue.length >= 20) {
					throw new JobError({
						message: 'Factory queue is full; retry delivery.',
					});
				}

				state.queue.push(event);

				// ponytail: retain the latest 256 delivery IDs per issue; use a TTL table if longer replay protection is needed.
				state.seen = [...state.seen, event.delivery].slice(-256);

				await this.save(state);
			});
		}

		async drain(): Promise<void> {
			await this.exclusive(async (state) => {
				if (state.active) {
					if (Date.now() - state.active.startedAt < JOB_TIMEOUT) return;

					await this.cleanup(state.active);

					state.active = undefined;
					state.message = `The last attempt timed out or was interrupted. A repository writer can retry it.`;

					await this.save(state);
					await this.writeSummary(state);
				}

				const event = state.queue[0];
				if (!event) return;

				// Schedule recovery before consuming the queued item or dispatching external work.
				await this.schedule(JOB_TIMEOUT / 1000 + 1, 'drain');
				try {
					const job = await prepareJob(event);
					state.queue.shift();
					if (!job) {
						await this.save(state);
						await this.schedule(0, 'drain');
						return;
					}

					state.event = event;

					if (
						state.reproduction &&
						(state.reproduction.fingerprint !== job.fingerprint ||
							state.reproduction.baseSha !== job.baseSha)
					) {
						state.reproduction = undefined;
						state.preview = undefined;
					}

					if (job.action === 'review') {
						state.message = `Pull request review is enabled. Review checks will be added in a future iteration.`;
						await this.save(state);
						await this.writeSummary(state);
						await this.schedule(0, 'drain');
						return;
					}

					if (
						job.action === 'preview' &&
						(state.reproduction?.status !== 'reproduced' ||
							state.reproduction.baseSha !== job.baseSha ||
							state.reproduction.fingerprint !== job.fingerprint)
					) {
						state.message = `A successful, writer-approved reproduction of this issue on the current default-branch commit is required before generating a fix. Run reproduce first.`;
						await this.save(state);
						await this.writeSummary(state);
						await this.schedule(0, 'drain');
						return;
					}

					if (job.action === 'reproduce') {
						state.reproduction = undefined;
						state.preview = undefined;
					}

					state.active = job;
					state.message = `Running ${job.action}.`;

					await this.save(state);
					await this.writeSummary(state);

					await dispatch(Factory, {
						id: getObjectName(job),
						message: {
							body: JSON.stringify(job),
							kind: 'signal',
							type: 'factory.job',
						},
					});
				} catch (error) {
					// Never post raw upstream errors or private source/log content.
					console.error(
						'Factory job admission failed',
						GitHubError.is(error) ? error.status : 'internal',
					);

					state.active = undefined;

					if (state.queue[0]?.delivery === event.delivery) state.queue.shift();

					state.message = `Unable to start this attempt. Check Worker logs and repository configuration, then retry.`;

					await this.save(state);
					await this.writeSummary(state);
					await this.schedule(30, 'drain');
				}
			});
		}

		async getJob(delivery: string): Promise<Job> {
			const state = await this.load();
			if (state.active?.delivery !== delivery) {
				throw new JobError({
					message: 'This attempt is no longer active.',
				});
			}

			return state.active;
		}

		async upsertSummaryComment(): Promise<void> {
			await this.exclusive(async (state) => this.writeSummary(state));
		}

		private async writeSummary(state: FactoryState): Promise<void> {
			if (!state.event) return;

			const github = await createGitHub(state.event);

			const botLogin = await getBotLogin();
			const body = renderSummary(state, botLogin);
			if (!state.commentId) {
				const comments = await getComments(github, state.event.number);
				state.commentId = comments.find(
					(comment) =>
						comment.user?.type === 'Bot' &&
						comment.user.login.toLowerCase() === botLogin.toLowerCase() &&
						comment.body?.startsWith(SUMMARY_MARKER),
				)?.id;
			}

			if (state.commentId) {
				try {
					await requestGitHub(github, UnknownSchema, {
						data: { body },
						method: 'PATCH',
						url: `/repos/{owner}/{repo}/issues/comments/${state.commentId}`,
					});
					await this.save(state);
					return;
				} catch (error) {
					if (!GitHubError.is(error) || error.status !== 404) throw error;
					state.commentId = undefined;
				}
			}

			const comment = await requestGitHub(github, CommentIdSchema, {
				data: { body },
				method: 'POST',
				url: `/repos/{owner}/{repo}/issues/${state.event.number}/comments`,
			});

			state.commentId = comment.id;

			await this.save(state);
		}

		private async currentJob(
			state: FactoryState,
			delivery: string,
		): Promise<Job | null> {
			if (state.active?.delivery !== delivery) return null;

			const current = await prepareJob(state.active);
			if (
				!current ||
				current.fingerprint !== state.active.fingerprint ||
				(state.active.action !== 'classify' &&
					current.baseSha !== state.active.baseSha)
			) {
				throw new JobError({
					message: `Issue, permissions, configuration, or base commit changed; retry the attempt.`,
				});
			}

			return {
				...state.active,
				config: current.config,
			};
		}

		async submitClassification(
			delivery: string,
			input: Classification,
		): Promise<void> {
			const result = v.parse(ClassificationSchema, input);

			await this.exclusive(async (state) => {
				const job = await this.currentJob(state, delivery);
				if (!job) return;

				if (job.action !== 'classify')
					throw new JobError({
						message: 'Classification is not authorized for this attempt.',
					});

				const github = await createGitHub(job);
				const labels = await getLabels(github);
				const selected = result.labels.filter(
					(suggestion, index, suggestions) =>
						labels.some((label) => label.name === suggestion.name) &&
						suggestions.findIndex(
							(label) => label.name === suggestion.name,
						) === index,
				);
				if (job.config.issues.applyLabels && selected.length)
					await requestGitHub(github, UnknownSchema, {
						data: { labels: selected.map((label) => label.name) },
						method: 'POST',
						url: `/repos/{owner}/{repo}/issues/${job.number}/labels`,
					});

				let typeMessage = '';
				if (job.config.issues.applyType) {
					try {
						await requestGitHub(github, UnknownSchema, {
							data: { type: result.type },
							method: 'PATCH',
							url: `/repos/{owner}/{repo}/issues/${job.number}`,
						});
					} catch (error) {
						if (!GitHubError.is(error) || ![403, 422].includes(error.status))
							throw error;
						typeMessage =
							' GitHub could not apply the suggested issue type. Check organization types and App permissions.';
					}
				}

				state.classification = { ...result, labels: selected };
				state.message = `Classification complete.${result.needsReproduction ? ' A repository writer can approve reproduction with the reproduce command.' : ''}${typeMessage}`;
				await this.finish(state, job);
			});
		}

		async submitReproduction(delivery: string, input: Reproduction): Promise<void> {
			const result = v.parse(ReproductionSchema, input);

			await this.exclusive(async (state) => {
				const job = await this.currentJob(state, delivery);
				if (!job) return;

				if (job.action !== 'reproduce' || !job.actor) {
					throw new JobError({
						message: 'Reproduction is not approved.',
					});
				}

				state.reproduction = {
					...result,
					approvedBy: job.actor,
					baseSha: job.baseSha,
					fingerprint: job.fingerprint,
				};
				state.message = `Reproduction ${result.status}.`;

				if (
					result.status === 'reproduced' &&
					job.config.issues.reproduction.upload.enabled
				) {
					const upload = await uploadReproduction(job, async (artifact) => {
						await this.schedule(
							new Date(artifact.expiresAt),
							'expireReproduction',
							artifact,
							{
								retry: {
									baseDelayMs: 60_000,
									maxAttempts: 10,
									maxDelayMs: 3_600_000,
								},
							},
						);
					});
					// TODO(@nurodev): Switch to using `upload.match({ ... })`
					if (upload.isOk()) {
						state.reproduction.artifact = upload.value;
					} else {
						state.message += ` ${upload.error.message}`;
					}
				}

				if (result.status === 'reproduced' && job.config.issues.fix.enabled) {
					state.queue.push(
						v.parse(EventSchema, {
							...job,
							action: 'preview',
							delivery: `${await digest(job.delivery)}:fix`,
						}),
					);
				}

				await this.finish(state, job);
			});
		}

		async submitFix(delivery: string, input: Fix): Promise<void> {
			const result = v.parse(FixSchema, input);

			await this.exclusive(async (state) => {
				const job = await this.currentJob(state, delivery);
				if (!job) return;

				if (
					job.action !== 'preview' ||
					state.reproduction?.status !== 'reproduced' ||
					state.reproduction.fingerprint !== job.fingerprint ||
					state.reproduction.baseSha !== job.baseSha
				) {
					throw new JobError({
						message: 'Fix generation is not approved.',
					});
				}

				state.message = `Fix attempt: ${result.evidence}`;

				if (result.status === 'fixed') {
					if (state.preview?.delivery !== job.delivery) {
						state.preview = await createFixPreview(job, result);
					}

					await this.save(state);

					if (
						job.config.issues.fix.publish &&
						state.preview.status === 'ready'
					) {
						const github = await createGitHub(job);
						state.preview.status = 'pending';
						await this.schedule(30, 'pollPreview');
						await this.save(state);
						await requestGitHub(github, UnknownSchema, {
							data: {
								inputs: {
									branch: state.preview.branch,
									issue: String(job.number),
									sha: state.preview.sha,
								},
								ref: job.defaultBranch,
							},
							method: 'POST',
							url: `/repos/{owner}/{repo}/actions/workflows/${encodeURIComponent(job.config.issues.fix.workflow)}/dispatches`,
						});
					}
				}
				await this.finish(state, job);
			});
		}

		async expireReproduction(artifact: ReproductionArtifact): Promise<void> {
			await this.exclusive(async (state) => {
				if (Date.now() < artifact.expiresAt) {
					await this.schedule(
						new Date(artifact.expiresAt),
						'expireReproduction',
						artifact,
					);
					return;
				}

				await this.env.REPRODUCTIONS.delete(artifact.key);

				if (state.reproduction?.artifact?.key === artifact.key) {
					await this.writeSummary(state);
				}
			});
		}

		async failJob(delivery: string): Promise<void> {
			await this.exclusive(async (state) => {
				if (state.active?.delivery !== delivery) return;
				state.message = `The agent did not produce a valid result. A repository writer can retry the attempt.`;
				await this.finish(state, state.active);
			});
		}

		private async finish(state: FactoryState, job: Job): Promise<void> {
			// Schedule before clearing active state so an interruption cannot strand the queue.
			await this.schedule(0, 'drain');
			await this.schedule(1, 'upsertSummaryComment', undefined, {
				retry: { baseDelayMs: 1000, maxAttempts: 3, maxDelayMs: 10_000 },
			});

			state.active = undefined;

			await this.save(state);
			await this.cleanup(job);
			await this.writeSummary(state);
		}

		private async cleanup(job: Job): Promise<void> {
			try {
				await destroyJobSandbox(job);
			} catch {
				console.warn(
					'Factory sandbox cleanup failed; container idle timeout remains active.',
				);
			}
		}

		async pollPreview(): Promise<void> {
			await this.exclusive(async (state) => {
				if (!state.event || state.preview?.status !== 'pending') return;

				await this.schedule(30, 'pollPreview');

				state.preview = await readPreview(
					await createGitHub(state.event),
					state.preview,
				);

				await this.save(state);
				await this.writeSummary(state);
			});
		}
	};
}

export type FactoryObject = InstanceType<ReturnType<typeof extendFactory>>;
