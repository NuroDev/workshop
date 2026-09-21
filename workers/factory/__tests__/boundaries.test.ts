import { createHmac } from 'node:crypto';

import { getSandbox } from '@cloudflare/sandbox';
import { testClient } from 'hono/testing';
import { http, HttpResponse } from 'msw';
import * as v from 'valibot';
import { afterEach, describe, expect, it, vi } from 'vitest';

import app from '../src/app';
import type { FactoryEvent, Job, Preview } from '../src/contracts';
import * as githubApi from '../src/github';
import { createGitHub, getLabels, getBotLogin } from '../src/github';
import {
	createFixPreview,
	isAllowedFixPath,
	parsePreviewPackages,
	readPreview,
} from '../src/preview';
import { ConfigSchema, getConfigSchema } from '../src/schemas/config';
import { SuggestedLabelSchema, ReproductionSchema } from '../src/schemas/contracts';
import { parseCommand, parseEvent } from '../src/webhook';
import { network } from './utils/network';

vi.mock('@cloudflare/sandbox', () => ({ getSandbox: vi.fn() }));
vi.mock('@flue/runtime/cloudflare', () => ({ cloudflareSandbox: vi.fn() }));

const event = {
	action: 'classify',
	actor: null,
	delivery: 'delivery-1',
	installationId: 1,
	number: 2,
	origin: 'https://factory.test',
	owner: 'owner',
	repo: 'repo',
	repositoryId: 3,
} satisfies FactoryEvent;
const payload = {
	action: 'opened',
	installation: {
		id: 1,
	},
	issue: {
		number: 2,
	},
	repository: {
		id: 3,
		name: 'repo',
		owner: {
			login: 'owner',
		},
	},
};
const headers = {
	botLogin: 'factory[bot]',
	delivery: 'delivery-1',
	event: 'issues',
	origin: 'https://factory.test',
};

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe('configuration and webhook admission', () => {
	it('uses safe defaults and rejects unknown configuration', () => {
		expect(v.parse(ConfigSchema, {})).toMatchObject({
			issues: {
				applyLabels: false,
				applyType: false,
				enabled: true,
				fix: {
					enabled: false,
					publish: false,
				},
				reproduction: {
					enabled: false,
				},
			},
		});
		expect(() =>
			v.parse(ConfigSchema, {
				issues: {
					reproduction: {
						approveAutomatically: true,
					},
				},
			}),
		).toThrow();
		expect(getConfigSchema()).toMatchObject({
			additionalProperties: false,
			type: 'object',
		});
	});

	it('rejects the old issue config layout and bounds artifact retention', () => {
		expect(() =>
			v.parse(ConfigSchema, {
				triage: {
					enabled: true,
				},
			}),
		).toThrow();

		for (const retentionDays of [0, 31, 1.5]) {
			expect(() =>
				v.parse(ConfigSchema, {
					issues: {
						reproduction: {
							upload: {
								retentionDays,
							},
						},
					},
				}),
			).toThrow();
		}

		expect(v.parse(ConfigSchema, {}).issues.reproduction.upload).toEqual({
			enabled: false,
			retentionDays: 7,
		});
	});

	it('supports model overrides and structured command options without changing providers', () => {
		const model = 'cloudflare/@cf/moonshotai/kimi-k2.6';
		expect(
			v.parse(ConfigSchema, {
				commands: {
					enabled: false,
				},
				model,
			}),
		).toMatchObject({
			commands: {
				enabled: false,
			},
			model,
		});
		expect(v.parse(ConfigSchema, {}).commands.enabled).toBe(true);
		expect(() => v.parse(ConfigSchema, { commands: false })).toThrow();
		expect(() => v.parse(ConfigSchema, { model: 'other/model' })).toThrow();
	});

	it.each([
		[
			'missing installation',
			JSON.stringify({ ...payload, installation: undefined }),
			'delivery-1',
			400,
		],
		[
			'unsafe repository',
			JSON.stringify({
				...payload,
				repository: { ...payload.repository, name: '../other' },
			}),
			'delivery-1',
			400,
		],
		['missing delivery', JSON.stringify(payload), '', 400],
		['oversized bytes', 'é'.repeat(500_001), 'delivery-1', 413],
	] as const)(
		'rejects %s before touching a DO',
		async (...[_label, body, delivery, status]) => {
			const getByName = vi.fn();

			const env = {
				FLUE_FACTORY_AGENT: { getByName },
				GITHUB_WEBHOOK_SECRET: 'test-secret',
			} as unknown as Env;

			const response = await app.request(
				'/channels/github/webhook',
				{
					body,
					headers: {
						'content-type': 'application/json',
						'x-github-delivery': delivery,
						'x-github-event': 'issues',
						'x-hub-signature-256': `sha256=${createHmac('sha256', 'test-secret').update(body).digest('hex')}`,
					},
					method: 'POST',
				},
				env,
			);
			expect(response.status).toBe(status);
			expect(getByName).not.toHaveBeenCalled();
		},
	);

	it('routes commands using the authenticated App identity', async () => {
		vi.spyOn(githubApi, 'getBotLogin').mockResolvedValue('custom-factory[bot]');

		const ingest = vi.fn();
		const env = {
			FLUE_FACTORY_AGENT: {
				getByName: () => ({
					ingest,
				}),
			},
			GITHUB_WEBHOOK_SECRET: 'test-secret',
		} as unknown as Env;

		const body = JSON.stringify({
			...payload,
			action: 'created',
			comment: {
				body: '@custom-factory reproduce',
				user: {
					login: 'writer',
					type: 'User',
				},
			},
		});
		const response = await app.request(
			'/channels/github/webhook',
			{
				body,
				headers: {
					'content-type': 'application/json',
					'x-github-delivery': 'command-1',
					'x-github-event': 'issue_comment',
					'x-hub-signature-256': `sha256=${createHmac('sha256', 'test-secret').update(body).digest('hex')}`,
				},
				method: 'POST',
			},
			env,
		);
		expect(response.status).toBe(202);
		expect(ingest).toHaveBeenCalledWith(
			expect.objectContaining({
				action: 'reproduce',
				actor: 'writer',
			}),
		);
	});

	it.each(['@factory reproduce', '@factory[bot] reproduce', ' @FACTORY reproduce\n'])(
		'accepts the exact command %s',
		(body) => {
			expect(parseCommand(body, 'factory[bot]')).toBe('reproduce');
		},
	);

	it.each([
		'> @factory reproduce',
		'Please @factory reproduce',
		'@factory reproduce now',
		'@other reproduce',
		'@factory preview\n@factory reproduce',
		'`@factory reproduce`',
	])('rejects embedded or malformed command %s', (body) => {
		expect(parseCommand(body, 'factory[bot]')).toBeNull();
	});

	it('ignores bot comments, edited comments, PR commands, and label feedback', () => {
		const comment = {
			body: '@factory reproduce',
			user: {
				login: 'writer',
				type: 'User',
			},
		};
		const commentHeaders = {
			...headers,
			event: 'issue_comment',
		};
		expect(
			parseEvent(
				{
					...payload,
					action: 'created',
					comment,
				},
				commentHeaders,
			),
		).toMatchObject({
			action: 'reproduce',
			actor: 'writer',
		});
		expect(
			parseEvent(
				{
					...payload,
					action: 'created',
					comment: {
						...comment,
						user: {
							...comment.user,
							type: 'Bot',
						},
					},
				},
				commentHeaders,
			),
		).toBeNull();
		expect(
			parseEvent(
				{
					...payload,
					action: 'edited',
					comment,
				},
				commentHeaders,
			),
		).toBeNull();
		expect(
			parseEvent(
				{
					...payload,
					action: 'created',
					comment,
					issue: {
						number: 2,
						pull_request: {},
					},
				},
				commentHeaders,
			),
		).toBeNull();
		expect(
			parseEvent(
				{
					...payload,
					action: 'labeled',
				},
				headers,
			),
		).toBeNull();
	});

	it.each(['missing', 'malformed', 'tampered'])(
		'rejects %s signatures through the Flue channel before admission',
		async (kind) => {
			const getByName = vi.fn();
			const env = {
				FLUE_FACTORY_AGENT: { getByName },
				GITHUB_WEBHOOK_SECRET: 'test-secret',
			} as unknown as Env;

			const body = JSON.stringify(payload);
			const signature = `sha256=${createHmac('sha256', 'test-secret').update(body).digest('hex')}`;
			const response = await app.request(
				'/channels/github/webhook',
				{
					body: kind === 'tampered' ? `${body} ` : body,
					headers: {
						'content-type': 'application/json',
						'x-github-delivery': 'signature-test',
						'x-github-event': 'issues',
						'x-hub-signature-256':
							kind === 'missing'
								? ''
								: kind === 'malformed'
									? 'sha256=00'
									: signature,
					},
					method: 'POST',
				},
				env,
			);
			expect(response.status).toBe(401);
			expect(getByName).not.toHaveBeenCalled();
		},
	);

	it.each([
		['ping', 200],
		['push', 202],
	] as const)('acknowledges %s without admitting work', async (eventName, status) => {
		const getByName = vi.fn();
		const env = {
			FLUE_FACTORY_AGENT: { getByName },
			GITHUB_WEBHOOK_SECRET: 'test-secret',
		} as unknown as Env;

		const body = '{}';
		const response = await app.request(
			'/channels/github/webhook',
			{
				body,
				headers: {
					'content-type': 'application/json',
					'x-github-delivery': 'ignored-test',
					'x-github-event': eventName,
					'x-hub-signature-256': `sha256=${createHmac('sha256', 'test-secret').update(body).digest('hex')}`,
				},
				method: 'POST',
			},
			env,
		);
		expect(response.status).toBe(status);
		expect(getByName).not.toHaveBeenCalled();
	});

	it('never touches a DO for unsigned requests and exposes the schema publicly', async () => {
		const getByName = vi.fn();
		const env = {
			FLUE_FACTORY_AGENT: { getByName },
			GITHUB_WEBHOOK_SECRET: 'test-secret',
		} as unknown as Env;

		const unsigned = await app.request(
			'/channels/github/webhook',
			{
				body: JSON.stringify(payload),
				headers: {
					'content-type': 'application/json',
				},
				method: 'POST',
			},
			env,
		);
		expect(unsigned.status).toBe(401);
		expect(getByName).not.toHaveBeenCalled();
		const schema = await testClient(app, env)['schema.json'].$get();
		expect(schema.status).toBe(200);
		expect(await schema.json()).toMatchObject({ type: 'object' });
	});

	it('routes signed issue and PR events to the same repository/number identity', async () => {
		const ingest = vi.fn();
		const getByName = vi.fn(() => ({ ingest }));
		const env = {
			FLUE_FACTORY_AGENT: { getByName },
			GITHUB_WEBHOOK_SECRET: 'test-secret',
		} as unknown as Env;

		const body = JSON.stringify(payload);
		const response = await app.request(
			'/channels/github/webhook',
			{
				body,
				headers: {
					'content-type': 'application/json',
					'x-github-delivery': 'delivery-1',
					'x-github-event': 'issues',
					'x-hub-signature-256': `sha256=${createHmac('sha256', 'test-secret').update(body).digest('hex')}`,
				},
				method: 'POST',
			},
			env,
		);
		expect(response.status).toBe(202);
		expect(getByName).toHaveBeenCalledWith('repo-3-issue-2');
		expect(ingest).toHaveBeenCalledWith({ ...event, origin: 'http://localhost' });
	});
});

describe('GitHub and output boundaries', () => {
	it('commits only bounded sandbox files, preserves executable mode, and creates a new branch', async () => {
		const job = {
			...event,
			action: 'preview',
			actor: 'writer',
			baseSha: 'a'.repeat(40),
			body: 'Issue',
			config: v.parse(ConfigSchema, {}),
			defaultBranch: 'main',
			fingerprint: 'fingerprint',
			startedAt: Date.now(),
			title: 'Issue',
		} satisfies Job;
		const readFile = vi.fn().mockResolvedValue({
			content: '#!/bin/sh\necho fixed\n',
		});
		vi.mocked(getSandbox).mockReturnValue({ readFile } as unknown as ReturnType<
			typeof getSandbox
		>);
		const writes = new Array<{ path: string; body: unknown }>();

		network.use(
			http.get(
				'https://api.github.com/repos/owner/repo/git/ref/*',
				() => new HttpResponse(null, { status: 404 }),
			),
			http.get('https://api.github.com/repos/owner/repo/git/commits/:sha', () =>
				HttpResponse.json({
					tree: { sha: 'b'.repeat(40) },
				}),
			),
			http.get('https://api.github.com/repos/owner/repo/git/trees/:sha', () =>
				HttpResponse.json({
					tree: [
						{
							mode: '100755',
							path: 'bin/run.sh',
							type: 'blob',
						},
					],
					truncated: false,
				}),
			),
			http.post(
				'https://api.github.com/repos/owner/repo/git/:kind',
				async ({ request }) => {
					writes.push({
						body: await request.json(),
						path: new URL(request.url).pathname,
					});
					return HttpResponse.json({
						sha: 'c'.repeat(40),
					});
				},
			),
		);

		const preview = await createFixPreview(job, {
			evidence: 'Test passed',
			files: [
				{
					deleted: false,
					path: 'bin/run.sh',
				},
			],
			status: 'fixed',
		});

		expect(preview.status).toBe('ready');
		expect(readFile).toHaveBeenCalledWith('/workspace/repo/bin/run.sh');
		expect(writes).toContainEqual({
			body: {
				base_tree: 'b'.repeat(40),
				tree: [
					{
						mode: '100755',
						path: 'bin/run.sh',
						sha: 'c'.repeat(40),
						type: 'blob',
					},
				],
			},
			path: '/repos/owner/repo/git/trees',
		});
		expect(writes).toContainEqual({
			body: {
				ref: `refs/heads/${preview.branch}`,
				sha: 'c'.repeat(40),
			},
			path: '/repos/owner/repo/git/refs',
		});
	});

	it('accepts publication only from GitHub Actions on the candidate commit', async () => {
		const preview = {
			branch: 'factory/issue-2-123456abcdef',
			delivery: event.delivery,
			packages: [],
			sha: 'a'.repeat(40),
			startedAt: Date.now(),
			status: 'pending',
		} satisfies Preview;
		const check = {
			app: {
				slug: 'other-app',
			},
			conclusion: 'success',
			head_sha: preview.sha,
			output: {
				summary: JSON.stringify({
					packages: [
						{
							name: 'pkg',
							url: 'https://pkg.pr.new/pkg@abc',
						},
					],
				}),
			},
			status: 'completed',
		};
		let checks = [check];
		network.use(
			http.get(
				'https://api.github.com/repos/owner/repo/commits/:sha/check-runs',
				() =>
					HttpResponse.json({
						check_runs: checks,
					}),
			),
		);

		const github = await createGitHub(event);

		const { status: pendingPreviewStatus } = await readPreview(github, preview);
		expect(pendingPreviewStatus).toBe('pending');

		checks = [
			{
				...check,
				app: {
					slug: 'github-actions',
				},
				head_sha: 'wrong-commit',
			},
		];
		const { status: wrongCommitPreviewStatus } = await readPreview(github, preview);
		expect(wrongCommitPreviewStatus).toBe('pending');

		checks = [
			{
				...check,
				app: {
					slug: 'github-actions',
				},
			},
		];
		const { status: publishedPreviewStatus } = await readPreview(github, preview);
		expect(publishedPreviewStatus).toBe('published');

		checks = [];
		const { status: failedPreviewStatus } = await readPreview(github, {
			...preview,
			startedAt: Date.now() - 31 * 60_000,
		});
		expect(failedPreviewStatus).toBe('failed');
	});

	it('signs App authentication and scopes installation tokens to one repository', async () => {
		let tokenRequests = 0;

		network.use(
			http.post(
				'https://api.github.com/app/installations/1/access_tokens',
				async ({ request }) => {
					tokenRequests++;

					expect(request.headers.get('authorization')).toMatch(
						/^bearer [^.]+\.[^.]+\.[^.]+$/i,
					);

					const json = await request.json();
					expect(json).toEqual({
						repository_ids: [3],
					});

					return HttpResponse.json({
						expires_at: new Date(Date.now() + 3_600_000).toISOString(),
						permissions: {},
						repository_selection: 'selected',
						token: 'scoped-token',
					});
				},
			),
			http.get('https://api.github.com/repos/owner/repo/labels', ({ request }) => {
				expect(request.headers.get('authorization')).toBe('token scoped-token');
				return HttpResponse.json([]);
			}),
		);

		const github = await createGitHub(event);
		await getLabels(github);
		expect(tokenRequests).toBe(1);
	});

	it('discovers the bot using App authentication and reports tagged API failures', async () => {
		network.use(
			http.get('https://api.github.com/app', ({ request }) => {
				expect(request.headers.get('authorization')).toMatch(
					/^bearer [^.]+\.[^.]+\.[^.]+$/i,
				);
				return HttpResponse.json({
					slug: 'my-factory',
				});
			}),
		);

		const botLogin = await getBotLogin();
		expect(botLogin).toBe('my-factory[bot]');

		network.use(
			http.get(
				'https://api.github.com/app',
				() => new HttpResponse(null, { status: 401 }),
			),
		);

		await expect(getBotLogin()).rejects.toMatchObject({
			_tag: 'GitHubError',
			message: 'GitHub request failed (HTTP 401).',
			status: 401,
		});
	});

	it('follows GitHub pagination links for all labels', async () => {
		const pages = new Array<string | null>();

		network.use(
			http.get('https://api.github.com/repos/owner/repo/labels', ({ request }) => {
				const page = new URL(request.url).searchParams.get('page');
				pages.push(page);

				if (page === '2')
					return HttpResponse.json([
						{
							description: 'Last',
							name: 'last',
						},
					]);

				return HttpResponse.json(
					Array.from(
						{
							length: 100,
						},
						(_, index) => ({
							description: null,
							name: `label-${index}`,
						}),
					),
					{
						headers: {
							Link: '<https://api.github.com/repos/owner/repo/labels?per_page=100&page=2>; rel="next"',
						},
					},
				);
			}),
		);

		const github = await createGitHub(event);
		const labels = await getLabels(github);

		expect(labels).toHaveLength(101);
		expect(pages).toEqual([null, '2']);
	});

	it.each([
		'../secret',
		'/etc/passwd',
		'.github/workflows/publish.yml',
		'src/.git/config',
		'src\\file',
		'src/../file',
		'file\nname',
		'',
	])('rejects unsafe fix path %s', (path) => {
		expect(isAllowedFixPath(path)).toBe(false);
	});

	it('accepts only safe package URLs and rejects a whole malformed result', () => {
		const pkg = {
			name: '@scope/pkg',
			url: 'https://pkg.pr.new/owner/repo/pkg@abc123',
		};

		expect(
			parsePreviewPackages(
				JSON.stringify({
					packages: [pkg],
				}),
			),
		).toEqual([pkg]);

		for (const url of [
			'http://pkg.pr.new/a',
			'https://evil.pkg.pr.new/a',
			'https://pkg.pr.new.evil.test/a',
			'https://pkg.pr.new/a;curl',
			'https://pkg.pr.new/a$(id)',
			'https://user@pkg.pr.new/a',
		]) {
			expect(
				parsePreviewPackages(
					JSON.stringify({
						packages: [
							pkg,
							{
								...pkg,
								url,
							},
						],
					}),
				),
			).toEqual([]);
		}
	});
});

it('requires an evidence-backed confidence level and only accepts the four reproduction outcomes', () => {
	for (const confidence of ['high', 'medium', 'low']) {
		expect(
			v.safeParse(SuggestedLabelSchema, {
				confidence,
				evidence: 'Explicit issue detail',
				name: 'bug',
			}).success,
		).toBe(true);
	}

	for (const suggestion of [
		{ confidence: 'certain', evidence: 'Detail', name: 'bug' },
		{ confidence: 'high', evidence: '', name: 'bug' },
		{ evidence: 'Detail', name: 'bug' },
	]) {
		expect(v.safeParse(SuggestedLabelSchema, suggestion).success).toBe(false);
	}

	for (const status of ['reproduced', 'not-reproduced', 'not-applicable', 'blocked']) {
		expect(
			v.safeParse(ReproductionSchema, { evidence: 'Observed result', status })
				.success,
		).toBe(true);
	}

	expect(
		v.safeParse(ReproductionSchema, {
			evidence: 'Setup failed',
			status: 'inconclusive',
		}).success,
	).toBe(false);
});
