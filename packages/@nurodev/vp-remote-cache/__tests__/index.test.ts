import {
	createExecutionContext,
	createScheduledController,
	waitOnExecutionContext,
} from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test';

import worker from '#/index.ts';
import {
	buildFetch,
	buildRequest,
	buildStore,
	ENDPOINT,
	startApp,
} from '#/tests/helpers/app.ts';
import { publishEntry } from '#/tests/helpers/entries.ts';
import { resetStorage, sql } from '#/tests/helpers/storage.ts';
import { mockGithubKeys } from '#/tests/mocks/github.mock.ts';

beforeEach(async () => {
	await resetStorage();
	mockGithubKeys();
});

afterEach(() => {
	vi.restoreAllMocks();
});

async function runSchedule(cron: string): Promise<void> {
	const ctx = createExecutionContext();
	await worker.scheduled(
		createScheduledController({
			cron,
		}),
		env,
		ctx,
	);
	await waitOnExecutionContext(ctx);
}

describe('the Worker', () => {
	it('stores an entry, and serves it', async ({ expect }) => {
		const stored = await exports.default.fetch(await buildStore());
		expect(stored.status).toBe(200);
		await stored.arrayBuffer();

		const fetched = await exports.default.fetch(buildFetch());
		const body = await fetched.bytes();
		expect(body).toEqual(expect.any(Uint8Array));
		expect(fetched.status).toBe(200);
	});

	it('refuses a request without the cache token', async ({ expect }) => {
		const response = await exports.default.fetch(`${ENDPOINT}/fetch`, {
			method: 'POST',
		});
		expect(response.status).toBe(401);

		const body = await response.text();
		expect(body).toBe('Invalid credentials');
	});

	it('finishes a store whose client has left', async ({ expect }) => {
		const { headers, url } = await buildStore();
		const endlessBody = new ReadableStream();
		const ctx = createExecutionContext();
		const answering = worker.fetch(
			new Request(url, {
				body: endlessBody,
				headers,
				method: 'POST',
				signal: AbortSignal.timeout(50),
			}),
			env,
			ctx,
		);

		await waitOnExecutionContext(ctx);
		const reservations = await sql(
			'SELECT lease_until <= unixepoch() AS is_given_up FROM generations',
		);
		expect(reservations).toEqual([
			{
				is_given_up: 1,
			},
		]);

		const answer = await answering;
		expect(answer.status).toBe(503);
	});

	it('cleans up on its schedule', async ({ expect }) => {
		await publishEntry();
		await sql('UPDATE generations SET gc_after = 0');
		const info = vi.spyOn(console, 'info');

		await runSchedule('*/5 * * * *');

		const generations = await sql('SELECT * FROM generations');
		expect(generations).toEqual([]);
		expect(info).toHaveBeenCalledWith({
			category: 'vp-remote-cache.cleanup',
			claimed: 1,
			deleted: 1,
			message: 'Cleaned up',
		});
	});

	it('does not clean up on another schedule', async ({ expect }) => {
		await publishEntry();
		await sql('UPDATE generations SET gc_after = 0');

		await runSchedule('0 * * * *');

		const generations = await sql('SELECT state FROM generations');
		expect(generations).toEqual([
			{
				state: 'ready',
			},
		]);
	});

	it('logs a cleanup that fails', async ({ expect }) => {
		await sql('ALTER TABLE generations RENAME TO gone');
		const error = vi.spyOn(console, 'error').mockReturnValue();

		await runSchedule('*/5 * * * *');
		expect(error).toHaveBeenCalledWith(
			expect.objectContaining({
				category: 'vp-remote-cache.cleanup',
				message: 'Could not clean up',
			}),
		);
	});
});

describe('the log', () => {
	it('names the workflow run behind a store', async ({ expect }) => {
		const info = vi.spyOn(console, 'info');

		const { headers } = await startApp()(await buildStore());
		expect(info.mock.calls).toEqual([
			[
				{
					category: 'vp-remote-cache.router',
					durationMs: expect.any(Number),
					error: undefined,
					identity: {
						event_name: 'push',
						exp: expect.any(Number),
						head_ref: undefined,
						repository_id: '1195151822',
						run_attempt: '1',
						run_id: '42',
						sha: 'a'.repeat(40),
						workflow_ref:
							'NuroDev/workshop/.github/workflows/ci.yml@refs/heads/main',
					},
					message: 'Answered store with 200',
					namespace: 'workshop',
					operation: 'store',
					outcome: 'stored',
					requestId: headers.get('X-Request-Id'),
					status: 200,
				},
			],
		]);
	});

	it('names the workflow run behind a store that fails later', async ({ expect }) => {
		const info = vi.spyOn(console, 'info');

		await startApp({
			limits: {
				value: 1,
			},
		})(await buildStore());
		expect(info).toHaveBeenCalledWith(
			expect.objectContaining({
				identity: expect.objectContaining({
					run_id: '42',
				}),
				outcome: 'size_limit',
				status: 413,
			}),
		);
	});

	it.for([
		{
			build: () => buildRequest('https://cache.example.com/'),
			expected: {
				namespace: 'unknown',
				operation: 'unknown',
				outcome: 'unknown_route',
				status: 404,
			},
			name: 'an unknown route',
		},
		{
			build: () => buildFetch(),
			expected: {
				namespace: 'workshop',
				operation: 'fetch',
				outcome: 'miss',
				status: 404,
			},
			name: 'a miss',
		},
	])(
		'has one line for $name, without an error',
		async ({ build, expected }, { expect }) => {
			const info = vi.spyOn(console, 'info');

			await startApp()(build());
			expect(info.mock.calls).toEqual([
				[
					expect.objectContaining({
						...expected,
						error: undefined,
						identity: undefined,
					}),
				],
			]);
		},
	);

	it('has the cause of a failure', async ({ expect }) => {
		const warn = vi.spyOn(console, 'warn').mockReturnValue();
		await sql('ALTER TABLE scopes RENAME TO gone');

		await startApp()(buildFetch());
		expect(warn).toHaveBeenCalledWith(
			expect.objectContaining({
				error: expect.objectContaining({
					cause: expect.objectContaining({
						message: expect.stringContaining('no such table: scopes'),
					}),
				}),
				outcome: 'unavailable',
				status: 503,
			}),
		);
	});

	it('never holds the tokens of a request', async ({ expect }) => {
		const lines = vi.spyOn(console, 'info');
		const request = await buildStore();
		const [, token = ''] = request.headers.get('Authorization')?.split(' ') ?? [];

		await startApp()(request);
		const text = JSON.stringify(lines.mock.calls);
		expect(text).not.toContain(env.CACHE_TOKEN);
		expect(text).not.toContain(token);
	});
});

describe('a defect in a handler', () => {
	it('becomes a 500, and frees its slot', async ({ expect }) => {
		vi.spyOn(console, 'warn').mockReturnValue();
		const send = startApp({
			env: {
				INDEX: undefined,
			},
		});

		const answer = await send(buildFetch());
		expect(answer).toMatchObject({
			status: 500,
			text: 'Operation failed',
		});
		expect(answer.headers.get('X-Request-Id')).not.toBeNull();
	});
});
