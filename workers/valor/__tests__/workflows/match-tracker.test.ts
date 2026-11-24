import { introspectWorkflowInstance } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { server } from '#/tests/mocks/server.ts';

import MATCH_DETAIL_HTML from '../../../../packages/@vlr-gg/parser/__tests__/fixtures/html/match-detail.html?raw';

// Match ID present in the parser fixture (parses with status: 'completed').
const COMPLETED_MATCH_ID = 608883;

// Minimal HTML the parser will accept as a `live` match scheduled at
// `scheduledEastern` (a `YYYY-MM-DD HH:MM:SS` string in US Eastern time —
// VLR.gg's `data-utc-ts` attribute is mislabeled and contains Eastern, not UTC).
function liveMatchHtml(scheduledEastern: string): string {
	return `
		<!DOCTYPE html><html><body>
			<div class="match-header">
				<div class="match-header-vs">
					<a class="match-header-link mod-1" href="/team/1/team-a/"><div class="wf-title-med">Team A</div></a>
					<div class="match-header-vs-score">
						<div class="match-header-vs-score">
							<div class="sp-hide"><span>0</span><span class="match-header-vs-score-colon">:</span><span>0</span></div>
						</div>
						<div class="match-header-vs-note mod-live">live</div>
					</div>
					<a class="match-header-link mod-2" href="/team/2/team-b/"><div class="wf-title-med">Team B</div></a>
				</div>
				<div class="match-header-date">
					<div class="moment-tz-convert" data-utc-ts="${scheduledEastern}"></div>
				</div>
			</div>
		</body></html>
	`;
}

// Live (or completed) match HTML with two maps, the second active once map 1 hits 13.
function matchHtml(map1Score: number, map2Score: number, completed = false): string {
	const mapsHtml = [
		{ name: 'Haven', team1: map1Score, team2: map1Score === 13 ? 2 : 0 },
		{ name: 'Ascent', team1: map2Score, team2: completed ? 5 : 0 },
	]
		.map(
			(map, index) => `
				<div class="vm-stats-game" data-game-id="${index + 1}">
					<div class="vm-stats-game-header">
						<div class="map"><span>${map.name}</span></div>
						<div class="team"><div class="score">${map.team1}</div></div>
						<div class="team mod-right"><div class="score">${map.team2}</div></div>
					</div>
				</div>
			`,
		)
		.join('');
	return liveMatchHtml('')
		.replace('>live</div>', completed ? '>final</div>' : '>live</div>')
		.replace('</body>', `${mapsHtml}</body>`);
}

// Serves `snapshots` in order for the match page and fails any extra poll.
function mockMatchPages(matchId: number, snapshots: Array<string>): () => number {
	let fetches = 0;
	server.use(
		http.get(`https://www.vlr.gg/${matchId}`, () => {
			const html = snapshots[fetches++];
			return html === undefined
				? HttpResponse.html('unexpected poll', { status: 500 })
				: HttpResponse.html(html);
		}),
	);
	return () => fetches;
}

interface DiscordRequest {
	body: Record<string, unknown>;
	method: string;
	url: URL;
}

// Mocks a forum-channel webhook: a POST with `thread_name` creates thread 900,
// and a POST with `thread_id` lands in that thread.
function mockDiscord(): Array<DiscordRequest> {
	const requests: Array<DiscordRequest> = [];
	let messages = 0;
	server.use(
		http.post('https://discord.com/api/webhooks/test/test', async ({ request }) => {
			const url = new URL(request.url);
			const body = (await request.json()) as Record<string, unknown>;
			requests.push({ body, method: request.method, url });
			return HttpResponse.json({
				channel_id: body.thread_name ? '900' : url.searchParams.get('thread_id'),
				id: String(++messages),
			});
		}),
		http.patch(
			'https://discord.com/api/webhooks/test/test/messages/:messageId',
			async ({ request }) => {
				requests.push({
					body: (await request.json()) as Record<string, unknown>,
					method: request.method,
					url: new URL(request.url),
				});
				return HttpResponse.json({ id: '1' });
			},
		),
	);
	return requests;
}

describe('MatchTrackerWorkflow', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('completes immediately for an already-completed match', async () => {
		server.use(
			http.get(`https://www.vlr.gg/${COMPLETED_MATCH_ID}`, () =>
				HttpResponse.html(MATCH_DETAIL_HTML),
			),
			http.post('https://discord.com/api/webhooks/test/test', () =>
				HttpResponse.json({ id: '42' }),
			),
		);

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-completed',
		);

		await env.MATCH_TRACKER.create({
			id: 'test-completed',
			params: { matchId: COMPLETED_MATCH_ID },
		});

		await instance.waitForStatus('complete');
		const output = (await instance.getOutput()) as {
			data: { id: number } | null;
			status: string;
		};

		expect(output.status).toBe('complete');
		expect(output.data?.id).toBe(COMPLETED_MATCH_ID);
	});

	it('errors out when the upstream fetch returns a non-OK status', async () => {
		server.use(
			http.get(`https://www.vlr.gg/${COMPLETED_MATCH_ID}`, () =>
				HttpResponse.html('upstream error', { status: 503 }),
			),
		);

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-fetch-error',
		);
		await instance.modify(async (m) => {
			await m.disableRetryDelays();
		});

		await env.MATCH_TRACKER.create({
			id: 'test-fetch-error',
			params: { matchId: COMPLETED_MATCH_ID },
		});

		await instance.waitForStatus('errored');
		const error = await instance.getError();
		expect(error.message).toMatch(/503/);
	});

	it('exits with status `forfeited` and posts the forfeit component message', async () => {
		const matchId = 999_002;
		const forfeitHtml = `
			<!DOCTYPE html><html><body>
				<div class="match-header">
					<div class="match-header-vs">
						<a class="match-header-link mod-1" href="/team/1/team-a/"><div class="wf-title-med">Team A</div></a>
						<div class="match-header-vs-score">
							<div class="match-header-vs-note">final (forfeit)</div>
							<div class="match-header-vs-score">
								<div class="sp-hide"><span class="match-header-vs-score-winner">1</span><span class="match-header-vs-score-colon">:</span><span class="match-header-vs-score-loser">0</span></div>
							</div>
							<div class="match-header-vs-note">Bo3</div>
						</div>
						<a class="match-header-link mod-2" href="/team/2/team-b/"><div class="wf-title-med">Team B</div></a>
					</div>
				</div>
			</body></html>
		`;

		mockMatchPages(matchId, [forfeitHtml]);
		const requests = mockDiscord();

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-forfeit',
		);

		await env.MATCH_TRACKER.create({
			id: 'test-forfeit',
			params: { matchId },
		});

		await instance.waitForStatus('complete');
		const output = (await instance.getOutput()) as {
			data: { status: string } | null;
			status: string;
		};

		expect(output.status).toBe('forfeited');
		expect(output.data?.status).toBe('forfeited');

		expect(requests).toHaveLength(1);
		expect(requests[0]?.url.searchParams.has('thread_id')).toBe(false);
		expect(requests[0]?.body).toMatchObject({
			allowed_mentions: { parse: [] },
			components: expect.any(Array),
			flags: 32768,
			thread_name: 'Team A vs Team B',
		});
		expect(requests[0]?.body).not.toHaveProperty('embeds');
		expect(requests[0]?.body).not.toHaveProperty('content');
		expect(JSON.stringify(requests[0]?.body.components)).toContain('Match Forfeited');
	});

	it('creates one match thread and posts every notification into it through a live lifecycle', async () => {
		const matchId = 999_004;
		const fetches = mockMatchPages(matchId, [
			matchHtml(1, 0),
			matchHtml(2, 0),
			matchHtml(13, 1),
			matchHtml(13, 13, true),
		]);
		const requests = mockDiscord();

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-component-lifecycle',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.disableRetryDelays();
		});
		await env.MATCH_TRACKER.create({
			id: 'test-component-lifecycle',
			params: { matchId },
		});

		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toMatchObject({
			data: { id: matchId, status: 'completed' },
			status: 'complete',
		});
		expect(fetches()).toBe(4);
		expect(requests.map((request) => request.method)).toEqual([
			'POST',
			'PATCH',
			'POST',
			'PATCH',
			'POST',
		]);
		for (const request of requests) {
			expect(request.url.searchParams.get('with_components')).toBe('true');
			expect(request.body).toMatchObject({
				components: expect.any(Array),
				flags: 32768,
			});
		}

		const [start, ...rest] = requests;
		expect(start?.url.searchParams.has('thread_id')).toBe(false);
		expect(start?.body.thread_name).toBe('Team A vs Team B');
		for (const request of rest) {
			expect(request.url.searchParams.get('thread_id')).toBe('900');
			expect(request.body).not.toHaveProperty('thread_name');
		}

		const posts = requests.filter((request) => request.method === 'POST');
		expect(posts).toHaveLength(3);
		expect(posts[0]?.body).toMatchObject({
			allowed_mentions: { parse: ['everyone'] },
			components: expect.arrayContaining([{ content: '@here', type: 10 }]),
		});
		expect(JSON.stringify(posts[0]?.body.components)).toContain('Match Started');
		expect(JSON.stringify(posts[1]?.body.components)).toContain('Map 1 Complete');
		expect(JSON.stringify(posts[2]?.body.components)).toContain('Match Complete');
		for (const post of posts) {
			expect(post.url.searchParams.get('wait')).toBe('true');
			expect(post.body).not.toHaveProperty('content');
			expect(post.body).not.toHaveProperty('embeds');
		}
		for (const post of posts.slice(1)) {
			expect(post.body.allowed_mentions).toEqual({ parse: [] });
			expect(JSON.stringify(post.body.components)).not.toContain('@here');
		}

		const patches = requests.filter((request) => request.method === 'PATCH');
		expect(patches).toHaveLength(2);
		expect(JSON.stringify(patches[0]?.body.components)).toContain('Map 1, Round 2');
		expect(JSON.stringify(patches[1]?.body.components)).toContain('Map 2, Round 1');
		for (const patch of patches) {
			expect(patch.url.pathname).toBe('/api/webhooks/test/test/messages/1');
			expect(patch.body).toMatchObject({
				allowed_mentions: { parse: [] },
				content: null,
				embeds: null,
			});
			expect(JSON.stringify(patch.body.components)).not.toContain('@here');
		}
	});

	it('reuses the thread id persisted by a replayed start step', async () => {
		const matchId = 999_005;
		mockMatchPages(matchId, [
			matchHtml(1, 0),
			matchHtml(2, 0),
			matchHtml(13, 13, true),
		]);
		const requests = mockDiscord();

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-thread-replay',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.mockStepResult(
				{ name: 'hook-start-initial' },
				{ channelId: '777', messageId: '55' },
			);
		});
		await env.MATCH_TRACKER.create({ id: 'test-thread-replay', params: { matchId } });

		await instance.waitForStatus('complete');
		expect(requests.map((request) => [request.method, request.url.pathname])).toEqual(
			[
				['PATCH', '/api/webhooks/test/test/messages/55'],
				['POST', '/api/webhooks/test/test'],
			],
		);
		for (const request of requests) {
			expect(request.url.searchParams.get('thread_id')).toBe('777');
			expect(request.body).not.toHaveProperty('thread_name');
		}
	});

	it('posts into the same thread when a hook step is retried', async () => {
		const matchId = 999_006;
		mockMatchPages(matchId, [matchHtml(1, 0), matchHtml(13, 13, true)]);
		const requests = mockDiscord();

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-thread-retry',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.disableRetryDelays();
			await m.mockStepError({ name: 'hook-complete-0' }, new Error('transient'), 1);
		});
		await env.MATCH_TRACKER.create({ id: 'test-thread-retry', params: { matchId } });

		await instance.waitForStatus('complete');
		expect(requests).toHaveLength(2);
		expect(requests[0]?.body.thread_name).toBe('Team A vs Team B');
		expect(requests[1]?.url.searchParams.get('thread_id')).toBe('900');
		expect(requests[1]?.body).not.toHaveProperty('thread_name');
		expect(JSON.stringify(requests[1]?.body.components)).toContain('Match Complete');
	});

	it('gives an in-flight instance with a legacy start message id a thread', async () => {
		const matchId = 999_007;
		mockMatchPages(matchId, [
			matchHtml(1, 0),
			matchHtml(2, 0),
			matchHtml(13, 1),
			matchHtml(13, 13, true),
		]);
		const requests = mockDiscord();

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-thread-legacy',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			// Instances started before match threads cached only the channel message id.
			await m.mockStepResult({ name: 'hook-start-initial' }, 'legacy-message');
		});
		await env.MATCH_TRACKER.create({ id: 'test-thread-legacy', params: { matchId } });

		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toMatchObject({ status: 'complete' });
		expect(requests.map((request) => request.method)).toEqual(['POST', 'POST']);
		expect(requests[0]?.url.searchParams.has('thread_id')).toBe(false);
		expect(requests[0]?.body.thread_name).toBe('Team A vs Team B');
		expect(JSON.stringify(requests[0]?.body.components)).toContain('Map 1 Complete');
		expect(requests[1]?.url.searchParams.get('thread_id')).toBe('900');
		expect(JSON.stringify(requests[1]?.body.components)).toContain('Match Complete');
	});

	it('recovers from a 429 with Retry-After and still completes', async () => {
		const matchId = 999_003;
		// Live match scheduled recently (ET is UTC-4 in July), so it is not stale
		const recentEastern = new Date(Date.now() - 5 * 60 * 60 * 1000)
			.toISOString()
			.replace('T', ' ')
			.slice(0, 19);

		let fetches = 0;
		server.use(
			http.get(`https://www.vlr.gg/${matchId}`, () => {
				fetches++;
				if (fetches === 1) return HttpResponse.html(liveMatchHtml(recentEastern));
				if (fetches === 2)
					return HttpResponse.html('slow down', {
						headers: { 'Retry-After': '60' },
						status: 429,
					});
				return HttpResponse.html(MATCH_DETAIL_HTML);
			}),
			http.post('https://discord.com/api/webhooks/test/test', () =>
				HttpResponse.json({ id: '42' }),
			),
			http.patch(/discord\.com\/api\/webhooks\/test\/test\/messages\/.*/, () =>
				HttpResponse.json({ id: '42' }),
			),
		);

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-retry-after',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.disableRetryDelays();
		});

		await env.MATCH_TRACKER.create({
			id: 'test-retry-after',
			params: { matchId },
		});

		await instance.waitForStatus('complete');
		const output = (await instance.getOutput()) as {
			data: { id: number } | null;
			status: string;
		};

		expect(output.status).toBe('complete');
		expect(fetches).toBeGreaterThanOrEqual(3);
	});

	it('exits with status `stale` when a live match is scheduled long ago', async () => {
		const matchId = 999_001;
		// Long past — well over the 1-day stale threshold
		server.use(
			http.get(`https://www.vlr.gg/${matchId}`, () =>
				HttpResponse.html(liveMatchHtml('2024-01-01 12:00:00')),
			),
		);

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-stale',
		);

		await env.MATCH_TRACKER.create({
			id: 'test-stale',
			params: { matchId },
		});

		await instance.waitForStatus('complete');
		const output = (await instance.getOutput()) as {
			data: null;
			status: string;
		};

		expect(output.status).toBe('stale');
		expect(output.data).toBeNull();
	});
});
