import { HttpResponse } from 'msw/http';
import { beforeEach, describe, it, vi } from 'vite-plus/test';

import { buildEvent, deliver } from '#/tests/helpers/queue.ts';
import {
	mockCloudflareResponse,
	mockLog,
	mockPreviews,
	mockWorker,
} from '#/tests/mocks/cloudflare.mock.ts';
import { mockDiscord } from '#/tests/mocks/discord.mock.ts';

const DASHBOARD_URL = `https://dash.cloudflare.com/f9f79265f388666de8122cfb508d7776/workers/services/view/my-worker/production`;

const CONSOLE_METHODS = ['debug', 'error', 'info', 'log', 'trace', 'warn'] as const;

function captureConsole(): Array<unknown> {
	const written: Array<unknown> = [];
	for (const method of CONSOLE_METHODS) {
		vi.spyOn(console, method).mockImplementation((...data: Array<unknown>) => {
			written.push(...data);
		});
	}

	return written;
}

beforeEach(() => {
	vi.restoreAllMocks();
});

describe('a successful production build', () => {
	it('is announced with its URL, and acked', async ({ expect }) => {
		mockWorker({
			domains: ['example.com', 'www.example.com'],
			workersDev: true,
		});
		const embeds = mockDiscord();

		const result = await deliver(
			buildEvent({
				commitMessage: 'Fix bug in authentication\n\nThe token had expired.',
			}),
		);

		expect(embeds).toEqual([
			{
				color: 0x57f287,
				fields: [
					{
						inline: true,
						name: 'Branch',
						value: '`main`',
					},
					{
						inline: false,
						name: 'Commit',
						value: '[`abc123d`](https://github.com/github-user/my-worker-repo/commit/abc123def456) Fix bug in authentication',
					},
					{
						inline: true,
						name: 'Duration',
						value: '1m 16s',
					},
					{
						inline: true,
						name: 'Build',
						value: `[View build](${DASHBOARD_URL}/builds/build-1)`,
					},
				],
				title: 'my-worker deployed',
				url: 'https://example.com',
			},
		]);
		expect(result).toEqual({
			acked: ['1'],
			retried: [],
		});
	});

	it.for([
		{
			name: 'its `workers.dev` URL when it has no domain',
			url: 'https://my-worker.example.workers.dev',
			workersDev: true,
		},
		{
			name: 'the dashboard when it has no public URL',
			url: `${DASHBOARD_URL}/builds/build-1`,
			workersDev: false,
		},
	])('links to $name', async ({ url, workersDev }, { expect }) => {
		mockWorker({
			workersDev,
		});
		const embeds = mockDiscord();

		await deliver(buildEvent());
		expect(embeds).toMatchObject([
			{
				url,
			},
		]);
	});
});

describe('a successful build of another branch', () => {
	it('is announced as a preview, with the URL of the Preview', async ({ expect }) => {
		mockPreviews({
			'feat/log in': ['https://feat-log-in-my-worker.example.workers.dev'],
		});
		const embeds = mockDiscord();

		await deliver(
			buildEvent({
				branch: 'feat/log in',
			}),
		);
		expect(embeds).toMatchObject([
			{
				title: 'my-worker preview deployed',
				url: 'https://feat-log-in-my-worker.example.workers.dev',
			},
		]);
		expect(embeds[0]?.fields).toContainEqual({
			inline: true,
			name: 'Build',
			value: `[View build](${DASHBOARD_URL}/previews/feat%2Flog%20in/builds/build-1)`,
		});
	});

	it.for([
		{
			name: 'the branch has no Preview',
			previews: {},
		},
		{
			name: 'the Preview has no URL',
			previews: {
				feature: [],
			},
		},
	])(
		'links to the dashboard without a warning when $name',
		async ({ previews }, { expect }) => {
			mockPreviews(previews);
			const embeds = mockDiscord();
			const written = captureConsole();

			await deliver(
				buildEvent({
					branch: 'feature',
				}),
			);
			expect(embeds).toMatchObject([
				{
					url: `${DASHBOARD_URL}/previews/feature/builds/build-1`,
				},
			]);
			expect(written).toEqual([]);
		},
	);
});

describe('a failed build', () => {
	const failedEvent = buildEvent({
		outcome: 'failure',
		type: 'failed',
	});

	it('is announced with the end of its log, across pages', async ({ expect }) => {
		mockLog([
			['Cloning repository...', 'Installing dependencies'],
			[
				'■  Aborting the upload operation because of conflicts.',
				'  ',
				'',
				'error: script "deploy" exited with code 1',
			],
			['Failed: error occurred while running deploy command'],
		]);
		const embeds = mockDiscord();

		const result = await deliver(failedEvent);
		expect(embeds).toMatchObject([
			{
				color: 0xed4245,
				description: [
					'```',
					'Cloning repository...',
					'Installing dependencies',
					'■  Aborting the upload operation because of conflicts.',
					'error: script "deploy" exited with code 1',
					'Failed: error occurred while running deploy command',
					'```',
				].join('\n'),
				title: 'my-worker build failed',
				url: `${DASHBOARD_URL}/builds/build-1`,
			},
		]);
		expect(result.acked).toEqual(['1']);
	});

	it('is announced with its log when the last page has no cursor', async ({
		expect,
	}) => {
		mockCloudflareResponse(() =>
			HttpResponse.json({
				result: {
					lines: [[1_746_067_739_132, 'Failed']],
					truncated: false,
				},
			}),
		);
		const embeds = mockDiscord();

		await deliver(failedEvent);
		expect(embeds[0]?.description).toBe('```\nFailed\n```');
	});

	it('shows only the last 15 lines', async ({ expect }) => {
		const lines = Array.from(
			{
				length: 16,
			},
			(_, index) => `line ${index + 1}`,
		);
		mockLog([lines]);
		const embeds = mockDiscord();

		await deliver(failedEvent);
		expect(embeds[0]?.description).toBe(
			`\`\`\`\n${lines.slice(1).join('\n')}\n\`\`\``,
		);
	});

	it('shows only the last 1500 characters', async ({ expect }) => {
		mockLog([[`start${'x'.repeat(1_497)}end`]]);
		const embeds = mockDiscord();

		await deliver(failedEvent);
		expect(embeds[0]?.description).toBe(`\`\`\`\n${'x'.repeat(1_497)}end\n\`\`\``);
	});

	it('replaces an emoji that the limit cuts in half', async ({ expect }) => {
		mockLog([[`🌀${'x'.repeat(1_499)}`]]);
		const embeds = mockDiscord();

		await deliver(failedEvent);
		expect(embeds[0]?.description).toBe(`\`\`\`\n\uFFFD${'x'.repeat(1_499)}\n\`\`\``);
	});

	it.for(
		[3, 4, 5, 6, 7, 8].map((length) => ({
			length,
		})),
	)(
		'keeps a run of $length backticks in the log from closing the block',
		async ({ length }, { expect }) => {
			const run = '`'.repeat(length);
			mockLog([
				[run, `${run}[link](https://example.com)`, `before ${run}`, 'after'],
			]);
			const embeds = mockDiscord();

			await deliver(failedEvent);
			const description = embeds[0]?.description;
			expect(description?.match(/`{3}/gu)).toHaveLength(2);
			expect(description).toMatch(/^```\n[^]*after\n```$/u);
		},
	);

	it('keeps backticks that the limit cuts from closing the block', async ({
		expect,
	}) => {
		mockLog([[`${'`'.repeat(5)}${'x'.repeat(1_497)}`]]);
		const embeds = mockDiscord();

		await deliver(failedEvent);
		expect(embeds[0]?.description).toBe(
			`\`\`\`\n\`\u200B\`${'x'.repeat(1_497)}\n\`\`\``,
		);
	});

	it('has no description when its log is blank', async ({ expect }) => {
		mockLog([['', '  ']]);
		const embeds = mockDiscord();

		await deliver(failedEvent);
		expect(embeds).toHaveLength(1);
		expect(embeds[0]).not.toHaveProperty('description');
	});

	it('is announced without a log that does not end within 20 pages', async ({
		expect,
	}) => {
		const log = mockLog([['Cloning repository...']], {
			isEndless: true,
		});
		const embeds = mockDiscord();
		const written = captureConsole();

		const result = await deliver(failedEvent);
		expect(log.reads).toBe(20);
		expect(embeds).toHaveLength(1);
		expect(embeds[0]).not.toHaveProperty('description');
		expect(written).toMatchObject([
			{
				error: {
					name: 'LogTooLongError',
				},
			},
		]);
		expect(result.acked).toEqual(['1']);
	});
});

describe('a cancelled build', () => {
	it.for([
		{
			event: buildEvent({
				outcome: 'canceled',
				type: 'canceled',
			}),
			name: 'a cancelled event',
		},
		{
			event: buildEvent({
				outcome: 'canceled',
				type: 'failed',
			}),
			name: 'a failed event with the outcome `canceled`',
		},
		{
			event: buildEvent({
				outcome: 'cancelled',
				type: 'failed',
			}),
			name: 'a failed event with the outcome `cancelled`',
		},
	])('is announced as cancelled from $name', async ({ event }, { expect }) => {
		const embeds = mockDiscord();

		const result = await deliver(event);
		expect(embeds).toMatchObject([
			{
				color: 0x95a5a6,
				title: 'my-worker build cancelled',
				url: `${DASHBOARD_URL}/builds/build-1`,
			},
		]);
		expect(result.acked).toEqual(['1']);
	});

	it('has no duration when it never ran', async ({ expect }) => {
		const embeds = mockDiscord();

		await deliver(
			buildEvent({
				outcome: 'canceled',
				runningAt: null,
				type: 'canceled',
			}),
		);
		expect(embeds[0]?.fields?.map(({ name }) => name)).toEqual([
			'Branch',
			'Commit',
			'Build',
		]);
	});
});

describe('an event with very long text', () => {
	it('stays inside the limits of an embed', async ({ expect }) => {
		const embeds = mockDiscord();

		await deliver(
			buildEvent({
				commitMessage: 'm'.repeat(2_000),
				outcome: 'canceled',
				type: 'canceled',
				workerName: 'w'.repeat(300),
			}),
		);
		expect(embeds[0]?.title).toBe(`${'w'.repeat(255)}…`);
		expect(embeds[0]?.fields?.[1]?.value).toMatch(/^\[`abc123d`\]\(.+\) m+…$/u);
		expect(embeds[0]?.fields?.[1]?.value).toHaveLength(1_024);
	});
});

describe.for([
	{
		name: 'an error',
		respond: () =>
			new HttpResponse(null, {
				status: 500,
			}),
	},
	{
		name: 'an unexpected shape',
		respond: () =>
			HttpResponse.json({
				result: {},
			}),
	},
])('a detail that Cloudflare answers with $name', ({ respond }) => {
	it.for([
		{
			event: buildEvent(),
			title: 'my-worker deployed',
			url: `${DASHBOARD_URL}/builds/build-1`,
		},
		{
			event: buildEvent({
				branch: 'feature',
			}),
			title: 'my-worker preview deployed',
			url: `${DASHBOARD_URL}/previews/feature/builds/build-1`,
		},
		{
			event: buildEvent({
				outcome: 'failure',
				type: 'failed',
			}),
			title: 'my-worker build failed',
			url: `${DASHBOARD_URL}/builds/build-1`,
		},
	])(
		'is left out of "$title", with a warning',
		async ({ event, title, url }, { expect }) => {
			mockCloudflareResponse(respond);
			const embeds = mockDiscord();
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

			const result = await deliver(event);
			expect(embeds).toMatchObject([
				{
					title,
					url,
				},
			]);
			expect(embeds[0]).not.toHaveProperty('description');
			expect(warn).toHaveBeenCalledTimes(1);
			expect(result.acked).toEqual(['1']);
		},
	);
});

describe('a message that is not a finished build', () => {
	it.for([
		{
			body: {
				...buildEvent(),
				payload: {},
			},
			expected: {
				acked: ['1'],
				retried: [],
			},
			name: 'dropped when its shape is wrong',
		},
		{
			body: {
				...buildEvent(),
				type: 'cf.workersBuilds.worker.build.started',
			},
			expected: {
				acked: [],
				retried: ['1'],
			},
			name: 'retried when its type is unknown',
		},
	])('is logged, and $name', async ({ body, expected }, { expect }) => {
		const embeds = mockDiscord();
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});

		const result = await deliver(body);
		expect(embeds).toEqual([]);
		expect(error).toHaveBeenCalledTimes(1);
		expect(result).toEqual(expected);
	});
});

describe('a post that Discord does not accept', () => {
	const cancelledEvent = buildEvent({
		outcome: 'canceled',
		type: 'canceled',
	});

	it.for([
		{
			message: 'Discord did not accept "my-worker build cancelled": HTTP 429',
			name: 'answers with an error',
			respond: () =>
				new HttpResponse(null, {
					status: 429,
				}),
		},
		{
			message: 'Discord did not accept "my-worker build cancelled": NetworkError',
			name: 'cannot be reached',
			respond: () => HttpResponse.error(),
		},
	])(
		'is retried without logging the webhook URL when it $name',
		async ({ message, respond }, { expect }) => {
			mockDiscord(respond);
			const written = captureConsole();

			const result = await deliver(cancelledEvent);
			expect(result).toEqual({
				acked: [],
				retried: ['1'],
			});
			expect(written).toMatchObject([
				{
					error: {
						message,
					},
				},
			]);
			expect(JSON.stringify(written)).not.toContain('test-webhook-token');
		},
	);

	it('does not hold back the other messages in the batch', async ({ expect }) => {
		const embeds = mockDiscord((embed) =>
			embed.title?.startsWith('broken')
				? new HttpResponse(null, {
						status: 500,
					})
				: undefined,
		);
		captureConsole();

		const result = await deliver(
			buildEvent({
				outcome: 'canceled',
				type: 'canceled',
				workerName: 'broken',
			}),
			cancelledEvent,
		);
		expect(embeds).toMatchObject([
			{
				title: 'my-worker build cancelled',
			},
		]);
		expect(result).toEqual({
			acked: ['2'],
			retried: ['1'],
		});
	});
});
