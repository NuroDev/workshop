import { postEmbed } from '@nurodev/workers-utils/discord';
import { isPermanentHttpError } from '@nurodev/workers-utils/fetch';
import { WorkflowEntrypoint } from 'cloudflare:workers';
import type { WorkflowEvent, WorkflowStep } from 'cloudflare:workers';
import { NonRetryableError } from 'cloudflare:workflows';

import { buildEmbed, buildTitle } from '#/lib/discord.ts';
import { fetchIsPublic, fetchStagedReleases } from '#/lib/npm.ts';
import { planRun, settleRun } from '#/lib/plan.ts';
import type { Visibility } from '#/lib/plan.ts';
import { readTrackedReleases, writeTrackedReleases } from '#/lib/tracked.ts';
import { logger } from '#/logger.ts';
import type { StagedRelease } from '#/schemas/staged-release.schema.ts';

/**
 * Announces in Discord each npm release that was staged, released, or rejected since the
 * last run.
 */
export class ReleaseNotifierWorkflow extends WorkflowEntrypoint<Env> {
	async run(
		_event: Readonly<WorkflowEvent<unknown>>,
		step: WorkflowStep,
	): Promise<void> {
		const { plan, tracked } = await step.do('plan-run', async () => {
			const stored = await readTrackedReleases(this.env.RELEASES_STATE);
			if (stored.isErr()) throw stored.error;

			const staged = await fetchStagedReleases(this.env.NPM_STAGE_TOKEN);
			if (staged.isErr()) {
				throw isPermanentHttpError(staged.error)
					? new NonRetryableError(staged.error.message)
					: staged.error;
			}

			const stagedIds = new Set(staged.value.map(({ id }) => id));
			const visibilityById = await checkVisibility(
				stored.value
					.map(({ release }) => release)
					.filter(({ id }) => !stagedIds.has(id)),
			);

			return {
				plan: planRun({
					staged: staged.value,
					tracked: stored.value,
					visibilityById,
				}),
				tracked: stored.value,
			};
		});

		const posts = await Promise.allSettled(
			plan.announcements.map(async (announcement) => {
				const { event, release } = announcement;
				return step.do(`announce-${event}-${release.id}`, async () => {
					const posted = await postEmbed(
						this.env.DISCORD_WEBHOOK_URL,
						buildEmbed(announcement),
					);
					if (posted.isErr()) {
						throw posted.error.isPermanent
							? new NonRetryableError(posted.error.message)
							: posted.error;
					}

					return release.id;
				});
			}),
		);
		const postedIds = posts
			.filter((post) => post.status === 'fulfilled')
			.map((post) => post.value);

		const nextTracked = settleRun(plan, postedIds);
		if (JSON.stringify(nextTracked) !== JSON.stringify(tracked)) {
			await step.do('save-tracked-releases', async () => {
				const saved = await writeTrackedReleases(
					this.env.RELEASES_STATE,
					nextTracked,
				);
				if (saved.isErr()) {
					throw saved.error;
				}
			});
		}

		const failed = plan.announcements.filter(
			({ release }) => !postedIds.includes(release.id),
		);
		if (failed.length > 0) {
			await step.do('report-failed-announcements', async () => {
				throw new NonRetryableError(
					`Could not announce: ${failed.map(buildTitle).join(', ')}`,
				);
			});
		}
	}
}

async function checkVisibility(
	releases: ReadonlyArray<StagedRelease>,
): Promise<Map<string, Visibility>> {
	const checks = await Promise.all(
		releases.map(async (release): Promise<[string, Visibility]> => {
			const isPublic = await fetchIsPublic(release);
			if (isPublic.isErr()) {
				logger.warn('Could not check whether {packageName} {version} is public', {
					error: isPublic.error,
					packageName: release.packageName,
					version: release.version,
				});
				return [release.id, 'unknown'];
			}

			return [release.id, isPublic.value ? 'public' : 'not-public'];
		}),
	);

	return new Map(checks);
}
