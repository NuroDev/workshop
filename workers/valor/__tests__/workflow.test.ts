import { introspectWorkflowInstance } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, it, vi } from 'vite-plus/test';

import { trackMatch } from '#/tests/helpers/workflow.ts';
import { mockDiscord, THREAD_ID } from '#/tests/mocks/discord.mock.ts';
import { server } from '#/tests/mocks/server.mock.ts';

const NO_MENTIONS = {
	parse: [],
};

afterEach(() => {
	vi.restoreAllMocks();
});

describe('a match', () => {
	it('gets a thread that pings once, a live scoreboard, and its result', async ({
		expect,
	}) => {
		const requests = mockDiscord();

		const id = await trackMatch([
			{
				maps: [[0, 0]],
				note: 'live',
			},
			{
				maps: [[1, 0]],
				note: 'live',
			},
			{
				maps: [
					[13, 5],
					[1, 0],
				],
				note: 'live',
			},
			{
				maps: [
					[13, 5],
					[13, 7],
				],
				note: 'live',
			},
			{
				maps: [
					[13, 5],
					[13, 7],
				],
				note: 'final',
			},
		]);

		expect(requests).toMatchObject([
			{
				body: {
					applied_tags: ['tag-0', 'tag-1', 'tag-2', 'tag-3'],
					message: {
						allowed_mentions: {
							parse: ['everyone'],
						},
						flags: 32_768,
					},
					name: 'One vs Two | VCT 2027: Pacific Kickoff',
				},
				request: 'POST /123456789/threads',
				text: expect.stringMatching(/@here.*Match Started/u),
			},
			{
				body: {
					allowed_mentions: NO_MENTIONS,
					flags: 32_768,
				},
				request: `PATCH /${THREAD_ID}/messages/${THREAD_ID}`,
				text: expect.stringContaining('Map 1, Round 1'),
			},
			{
				request: `PATCH /${THREAD_ID}/messages/${THREAD_ID}`,
				text: expect.stringContaining('Map 2, Round 1'),
			},
			{
				body: {
					allowed_mentions: NO_MENTIONS,
					enforce_nonce: true,
					flags: 32_768,
					nonce: `${id}-map-1`,
				},
				request: `POST /${THREAD_ID}/messages`,
				text: expect.stringContaining('Map 1 Complete'),
			},
			{
				request: `PATCH /${THREAD_ID}/messages/${THREAD_ID}`,
				text: expect.stringContaining('Map 2, Round 20'),
			},
			{
				body: {
					nonce: `${id}-result`,
				},
				request: `POST /${THREAD_ID}/messages`,
				text: expect.stringContaining('Match Complete'),
			},
			{
				body: {
					allowed_mentions: NO_MENTIONS,
					flags: 32_768,
				},
				request: `PATCH /${THREAD_ID}/messages/${THREAD_ID}`,
				text: expect.stringMatching(/^(?!.*live).*Match Complete/iu),
			},
			{
				body: {
					applied_tags: ['tag-0', 'tag-1', 'tag-2', 'tag-4'],
					archived: true,
				},
				request: `PATCH /${THREAD_ID}`,
			},
		]);
	});

	it('gets a message for each map while its format is unknown', async ({ expect }) => {
		const requests = mockDiscord();

		await trackMatch(
			[
				{
					maps: [[5, 13]],
					note: 'live',
				},
				{
					maps: [[5, 13]],
					note: 'final',
				},
			],
			'',
		);

		expect(requests.map(({ request }) => request)).toEqual([
			'POST /123456789/threads',
			`PATCH /${THREAD_ID}/messages/${THREAD_ID}`,
			`POST /${THREAD_ID}/messages`,
			`POST /${THREAD_ID}/messages`,
			`PATCH /${THREAD_ID}/messages/${THREAD_ID}`,
			`PATCH /${THREAD_ID}`,
		]);
	});

	it('gets a thread for its result only, without a ping, when it was not seen live', async ({
		expect,
	}) => {
		const requests = mockDiscord();

		await trackMatch([
			{
				maps: [],
				note: 'forfeit',
			},
		]);

		expect(requests).toMatchObject([
			{
				body: {
					message: {
						allowed_mentions: NO_MENTIONS,
						flags: 32_768,
					},
				},
				request: 'POST /123456789/threads',
				text: expect.stringContaining('Match Forfeited'),
			},
			{
				body: {
					archived: true,
				},
				request: `PATCH /${THREAD_ID}`,
			},
		]);
	});

	it('gets a message for a map once its score is published', async ({ expect }) => {
		const requests = mockDiscord();

		await trackMatch([
			{
				maps: [null, [1, 0]],
				note: 'live',
			},
			{
				maps: [null, [5, 13], [1, 0]],
				note: 'live',
			},
			{
				maps: [[5, 13], [5, 13], null],
				note: 'live',
			},
			{
				maps: [
					[5, 13],
					[5, 13],
				],
				note: 'final',
			},
		]);

		const posts = requests
			.filter(({ request }) => request === `POST /${THREAD_ID}/messages`)
			.map(({ text }) => /Map \d Complete|Match Complete/u.exec(text)?.[0]);
		expect(posts).toEqual(['Map 2 Complete', 'Map 1 Complete', 'Match Complete']);
	});

	it('loses its status when the site never shows a result', async ({ expect }) => {
		const requests = mockDiscord();

		await trackMatch([
			{
				maps: [],
				note: 'live',
				time: new Date(),
			},
			{
				maps: [],
				note: 'live',
				time: new Date(Date.now() - 80 * 60 * 60 * 1_000),
			},
		]);

		expect(requests.slice(-2)).toMatchObject([
			{
				request: `PATCH /${THREAD_ID}/messages/${THREAD_ID}`,
				text: expect.stringContaining('No Result'),
			},
			{
				body: {
					applied_tags: ['tag-0', 'tag-1', 'tag-2'],
					archived: true,
				},
				request: `PATCH /${THREAD_ID}`,
			},
		]);
	});

	it('gets nothing when it is cancelled before it starts', async ({ expect }) => {
		const requests = mockDiscord();

		await trackMatch([
			{
				maps: [],
				note: 'cancelled',
			},
		]);

		expect(requests).toEqual([]);
	});
});

describe('when Discord is down', () => {
	it('the thread starts with the next message that works', async ({ expect }) => {
		const logged = vi.spyOn(console, 'error').mockReturnValue();
		let polls = 0;
		const requests = mockDiscord(
			(request) => request.startsWith('GET') && polls++ < 6,
		);

		await trackMatch([
			{
				maps: [[1, 0]],
				note: 'live',
			},
			{
				maps: [
					[13, 0],
					[1, 0],
				],
				note: 'live',
			},
			{
				maps: [
					[13, 0],
					[13, 0],
				],
				note: 'final',
			},
		]);

		expect(requests).toMatchObject([
			{
				body: {
					message: {
						allowed_mentions: NO_MENTIONS,
					},
				},
				request: 'POST /123456789/threads',
				text: expect.stringContaining('Map 1 Complete'),
			},
			{
				request: `POST /${THREAD_ID}/messages`,
				text: expect.stringContaining('Match Complete'),
			},
			{
				body: {
					archived: true,
				},
				request: `PATCH /${THREAD_ID}`,
			},
		]);
		expect(logged).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				hook: 'onMatchStart',
				message: 'A hook failed after its retries',
			}),
		);
	});

	it('the scoreboard waits for the next round', async ({ expect }) => {
		const logged = vi.spyOn(console, 'warn').mockReturnValue();
		let edits = 0;
		const requests = mockDiscord(
			(request) => request.includes(`/messages/`) && edits++ === 0,
		);

		await trackMatch([
			{
				maps: [[1, 0]],
				note: 'live',
			},
			{
				maps: [[2, 0]],
				note: 'live',
			},
			{
				maps: [],
				note: 'cancelled',
			},
		]);

		expect(edits).toBe(3);
		expect(requests).toMatchObject([
			{
				request: 'POST /123456789/threads',
			},
			{
				request: `PATCH /${THREAD_ID}/messages/${THREAD_ID}`,
				text: expect.stringContaining('Round 2'),
			},
			{
				request: `PATCH /${THREAD_ID}/messages/${THREAD_ID}`,
				text: expect.stringContaining('Match Cancelled'),
			},
			{
				body: {
					applied_tags: ['tag-0', 'tag-1', 'tag-2'],
					archived: true,
				},
				request: `PATCH /${THREAD_ID}`,
			},
		]);
		expect(logged).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				message: expect.stringContaining('Could not update the scoreboard'),
			}),
		);
	});

	it('the thread is archived without the last edit of its scoreboard', async ({
		expect,
	}) => {
		const logged = vi.spyOn(console, 'warn').mockReturnValue();
		const requests = mockDiscord((request) =>
			request.startsWith(`PATCH /${THREAD_ID}/messages/`),
		);

		await trackMatch([
			{
				maps: [],
				note: 'live',
			},
			{
				maps: [],
				note: 'final',
			},
		]);

		expect(requests.map(({ request }) => request)).toEqual([
			'POST /123456789/threads',
			`POST /${THREAD_ID}/messages`,
			`PATCH /${THREAD_ID}`,
		]);
		expect(logged).toHaveBeenCalledOnce();
	});

	it('the archive is tried again', async ({ expect }) => {
		let lookups = 0;
		const requests = mockDiscord(
			(request) => request.startsWith('GET') && lookups++ === 1,
		);

		await trackMatch([
			{
				maps: [],
				note: 'live',
			},
			{
				maps: [],
				note: 'final',
			},
		]);

		expect(requests.at(-1)).toMatchObject({
			body: {
				archived: true,
			},
			request: `PATCH /${THREAD_ID}`,
		});
	});
});

describe('a scheduled run', () => {
	it('tracks the VCT matches that are listed', async ({ expect }) => {
		const requests = mockDiscord();
		server.use(
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html(`
					<a class="match-item" href="/9001/a"><div class="match-item-event">VCT 2027</div></a>
					<a class="match-item" href="/9002/b"><div class="match-item-event">Other</div></a>
				`),
			),
			http.get('https://www.vlr.gg/events', ({ request }) =>
				HttpResponse.html(
					new URL(request.url).search === '?tier=60'
						? `<div class="events-container">
								<a class="event-item" href="/event/1/a">
									<div class="event-item-title">VCT 2027</div>
								</a>
							</div>`
						: null,
				),
			),
			http.get('https://www.vlr.gg/9001', () =>
				HttpResponse.html(`
					<div class="match-header">
						<a class="match-header-link mod-1"></a>
						<div class="match-header-vs-note">cancelled</div>
						<a class="match-header-link mod-2"></a>
					</div>
				`),
			),
		);

		await using run = await introspectWorkflowInstance(env.VALOR, 'scheduled');
		await env.VALOR.create({
			id: 'scheduled',
		});
		await run.waitForStatus('complete');

		const output = await run.getOutput();
		expect(output).toEqual({
			restarted: [],
			started: [9_001],
		});
		await vi.waitFor(async () => {
			const instance = await env.VALOR.get('match-9001');
			const { status } = await instance.status();
			expect(status).toBe('complete');
		});
		expect(requests).toEqual([]);
	});
});

describe('a request', () => {
	it('is not found, because the Worker serves nothing', async ({ expect }) => {
		const response = await exports.default.fetch('https://valor.example.com/');
		expect(response.status).toBe(404);
	});
});
