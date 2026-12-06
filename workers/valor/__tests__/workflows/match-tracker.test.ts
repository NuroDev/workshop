import { parseMatch } from '@vlr-gg/parser';
import { introspectWorkflowInstance } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import ENTERPRISE_RESULT_HTML from '#/tests/fixtures/html/match-794021-header.html?raw';
import LEONES_RESULT_HTML from '#/tests/fixtures/html/match-794180-header.html?raw';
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
	path: string;
}

const DISCORD_API = 'https://discord.com/api/v10';

// Tag IDs of the mocked forum, by name.
const TAGS = { Completed: '5', Forfeited: '6', Live: '4', VCT: '3' };

// Mocks the bot API for forum `100`: creating a thread returns thread 900 (its
// starter message shares the ID), and posts in a thread get increasing IDs.
// Records every non-GET request.
function mockDiscord(): Array<DiscordRequest> {
	const requests: Array<DiscordRequest> = [];
	let messages = 0;
	async function record(
		request: Pick<Request, 'json' | 'method' | 'url'>,
	): Promise<void> {
		requests.push({
			body: (await request.json()) as Record<string, unknown>,
			method: request.method,
			path: new URL(request.url).pathname.replace('/api/v10', ''),
		});
	}
	server.use(
		http.get(`${DISCORD_API}/channels/100`, () =>
			HttpResponse.json({
				available_tags: Object.entries(TAGS).map(([name, id]) => ({ id, name })),
				id: '100',
			}),
		),
		http.post(`${DISCORD_API}/channels/100/threads`, async ({ request }) => {
			await record(request);
			return HttpResponse.json({
				id: '900',
				message: { channel_id: '900', id: '900' },
			});
		}),
		http.post(
			`${DISCORD_API}/channels/:threadId/messages`,
			async ({ params, request }) => {
				await record(request);
				return HttpResponse.json({
					channel_id: params.threadId,
					id: String(++messages),
				});
			},
		),
		http.patch(
			`${DISCORD_API}/channels/:threadId/messages/:messageId`,
			async ({ request }) => {
				await record(request);
				return HttpResponse.json({ id: '1' });
			},
		),
		http.patch(`${DISCORD_API}/channels/:threadId`, async ({ request }) => {
			await record(request);
			return HttpResponse.json({ id: '900' });
		}),
	);
	return requests;
}

describe('MatchTrackerWorkflow', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('completes immediately for an already-completed match and archives its thread', async () => {
		server.use(
			http.get(`https://www.vlr.gg/${COMPLETED_MATCH_ID}`, () =>
				HttpResponse.html(MATCH_DETAIL_HTML),
			),
		);
		const requests = mockDiscord();

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-completed',
		);

		await env.MATCH_TRACKER.create({
			id: 'test-completed',
			params: { matchId: COMPLETED_MATCH_ID, tier: 'vct' },
		});

		await instance.waitForStatus('complete');
		const output = (await instance.getOutput()) as {
			data: { id: number } | null;
			status: string;
		};

		expect(output.status).toBe('complete');
		expect(output.data?.id).toBe(COMPLETED_MATCH_ID);
		expect(requests.map(({ method, path }) => [method, path])).toEqual([
			['POST', '/channels/100/threads'],
			['PATCH', '/channels/900'],
		]);
		expect(requests[0]?.body.applied_tags).toEqual(
			expect.arrayContaining([TAGS.VCT, TAGS.Completed]),
		);
		expect(requests[1]?.body).toEqual({
			applied_tags: expect.arrayContaining([TAGS.VCT, TAGS.Completed]),
			archived: true,
		});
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

	it('exits with status `forfeited`, posts the forfeit message and tags the thread Forfeited', async () => {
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

		expect(requests.map(({ method, path }) => [method, path])).toEqual([
			['POST', '/channels/100/threads'],
			['PATCH', '/channels/900'],
		]);
		expect(requests[0]?.body).toEqual({
			applied_tags: [TAGS.Forfeited],
			message: {
				allowed_mentions: { parse: [] },
				components: expect.any(Array),
				flags: 32768,
			},
			name: 'Team A vs Team B',
		});
		expect(JSON.stringify(requests[0]?.body.message)).toContain('Match Forfeited');
		expect(requests[1]?.body).toEqual({
			applied_tags: [TAGS.Forfeited],
			archived: true,
		});
	});

	it('creates one tagged thread, posts every notification into it and archives it through a live lifecycle', async () => {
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
			params: { matchId, tier: 'vct' },
		});

		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toMatchObject({
			data: { id: matchId, status: 'completed' },
			status: 'complete',
		});
		expect(fetches()).toBe(4);
		expect(requests.map(({ method, path }) => [method, path])).toEqual([
			['POST', '/channels/100/threads'],
			['PATCH', '/channels/900/messages/900'],
			['POST', '/channels/900/messages'],
			['PATCH', '/channels/900/messages/900'],
			['POST', '/channels/900/messages'],
			['PATCH', '/channels/900'],
		]);

		const [start, firstEdit, mapPost, secondEdit, completePost, archive] = requests;
		expect(start?.body).toEqual({
			applied_tags: [TAGS.VCT, TAGS.Live],
			message: {
				allowed_mentions: { parse: ['everyone'] },
				components: expect.arrayContaining([{ content: '@here', type: 10 }]),
				flags: 32768,
			},
			name: 'Team A vs Team B',
		});
		expect(JSON.stringify(start?.body.message)).toContain('Match Started');

		for (const post of [mapPost, completePost]) {
			expect(post?.body).toEqual({
				allowed_mentions: { parse: [] },
				components: expect.any(Array),
				enforce_nonce: true,
				flags: 32768,
				nonce: expect.stringMatching(/^[\da-f]{25}$/),
			});
			expect(JSON.stringify(post?.body.components)).not.toContain('@here');
		}
		expect(mapPost?.body.nonce).not.toBe(completePost?.body.nonce);
		expect(JSON.stringify(mapPost?.body.components)).toContain('Map 1 Complete');
		expect(JSON.stringify(completePost?.body.components)).toContain('Match Complete');

		for (const edit of [firstEdit, secondEdit]) {
			expect(edit?.body).toEqual({
				allowed_mentions: { parse: [] },
				components: expect.any(Array),
				flags: 32768,
			});
			expect(JSON.stringify(edit?.body.components)).not.toContain('@here');
		}
		expect(JSON.stringify(firstEdit?.body.components)).toContain('Map 1, Round 2');
		expect(JSON.stringify(secondEdit?.body.components)).toContain('Map 2, Round 1');

		expect(archive?.body).toEqual({
			applied_tags: [TAGS.VCT, TAGS.Completed],
			archived: true,
		});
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
		expect(requests.map(({ method, path }) => [method, path])).toEqual([
			['PATCH', '/channels/777/messages/55'],
			['POST', '/channels/777/messages'],
			['PATCH', '/channels/777'],
		]);
	});

	it('resumes a postponed Leones match without ageing its cached live snapshots', async () => {
		const matchId = 794_180;
		const final = parseMatch(LEONES_RESULT_HTML, matchId).unwrap();
		const live = {
			...final,
			scheduledAt: '2026-11-26T22:00:00.000Z',
			status: 'live',
			team1: { ...final.team1, score: 0 },
			team2: { ...final.team2, score: 0 },
		};
		const requests = mockDiscord();
		const fetches = mockMatchPages(matchId, [LEONES_RESULT_HTML]);

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-postponed-replay',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.mockStepResult({ name: 'fetch-initial' }, live);
			await m.mockStepResult(
				{ name: 'hook-start-initial' },
				{ channelId: '777', messageId: '777' },
			);
			await m.mockStepResult(
				{ name: 'fetch-0' },
				{ match: live, retryAfterMs: null },
			);
			await m.mockStepResult(
				{ name: 'fetch-1' },
				{
					match: {
						...live,
						scheduledAt: final.scheduledAt,
						status: 'upcoming',
					},
					retryAfterMs: null,
				},
			);
		});
		await env.MATCH_TRACKER.create({
			id: 'test-postponed-replay',
			params: { matchId, tier: 'vct' },
		});

		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toMatchObject({
			data: {
				id: matchId,
				status: 'completed',
				team1: { score: 2 },
				team2: { score: 1 },
			},
			status: 'complete',
		});
		expect(fetches()).toBe(1);
		expect(requests.map(({ method, path }) => [method, path])).toEqual([
			['POST', '/channels/777/messages'],
			['PATCH', '/channels/777'],
		]);
		expect(requests[1]?.body).toEqual({
			applied_tags: [TAGS.VCT, TAGS.Completed],
			archived: true,
		});
	});

	it('archives the Enterprise thread when the result arrives after the fast poll cap', async () => {
		const matchId = 794_021;
		const fetches = mockMatchPages(matchId, [
			...Array.from({ length: 721 }, () => liveMatchHtml('')),
			ENTERPRISE_RESULT_HTML,
		]);
		const requests = mockDiscord();

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-late-result',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
		});
		await env.MATCH_TRACKER.create({
			id: 'test-late-result',
			params: { matchId, tier: 'vct' },
		});

		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toMatchObject({
			data: {
				id: matchId,
				status: 'completed',
				team1: { score: 2 },
				team2: { score: 0 },
			},
			status: 'complete',
		});
		expect(fetches()).toBe(722);
		expect(requests.map(({ method, path }) => [method, path])).toEqual([
			['POST', '/channels/100/threads'],
			['POST', '/channels/900/messages'],
			['PATCH', '/channels/900'],
		]);
		expect(requests[2]?.body).toEqual({
			applied_tags: [TAGS.VCT, TAGS.Completed],
			archived: true,
		});
	}, 60_000);

	it('archives a stalled thread without a result tag when VLR never confirms a result', async () => {
		const matchId = 999_010;
		const staleHtml = liveMatchHtml('2024-01-01 12:00:00');
		const fetches = mockMatchPages(matchId, [
			liveMatchHtml(''),
			...Array.from({ length: 97 }, () => staleHtml),
		]);
		const requests = mockDiscord();

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-unresolved-result',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
		});
		await env.MATCH_TRACKER.create({
			id: 'test-unresolved-result',
			params: { matchId, tier: 'vct' },
		});

		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toMatchObject({ data: null, status: 'stale' });
		expect(fetches()).toBe(98);
		expect(requests.map(({ method, path }) => [method, path])).toEqual([
			['POST', '/channels/100/threads'],
			['PATCH', '/channels/900'],
		]);
		expect(requests[1]?.body).toEqual({ applied_tags: [TAGS.VCT], archived: true });
	});

	it('posts and archives once when the complete and archive steps are retried', async () => {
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
			await m.mockStepError({ name: 'hook-archive-0' }, new Error('transient'), 1);
		});
		await env.MATCH_TRACKER.create({ id: 'test-thread-retry', params: { matchId } });

		await instance.waitForStatus('complete');
		expect(requests.map(({ method, path }) => [method, path])).toEqual([
			['POST', '/channels/100/threads'],
			['POST', '/channels/900/messages'],
			['PATCH', '/channels/900'],
		]);
		expect(JSON.stringify(requests[1]?.body.components)).toContain('Match Complete');
	});

	it('retries a failed archive request without posting the result again', async () => {
		const matchId = 999_008;
		mockMatchPages(matchId, [matchHtml(1, 0), matchHtml(13, 13, true)]);
		const requests = mockDiscord();
		let failedArchives = 0;
		server.use(
			http.patch(
				`${DISCORD_API}/channels/900`,
				() => {
					failedArchives++;
					return HttpResponse.text('unavailable', { status: 503 });
				},
				{ once: true },
			),
		);
		vi.spyOn(console, 'error').mockImplementation(() => {});

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-archive-retry',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.disableRetryDelays();
		});
		await env.MATCH_TRACKER.create({ id: 'test-archive-retry', params: { matchId } });

		await instance.waitForStatus('complete');
		expect(failedArchives).toBe(1);
		expect(requests.map(({ method, path }) => [method, path])).toEqual([
			['POST', '/channels/100/threads'],
			['POST', '/channels/900/messages'],
			['PATCH', '/channels/900'],
		]);
		expect(requests[2]?.body).toMatchObject({ archived: true });
	});

	it('still completes when archiving keeps failing after its retries', async () => {
		const matchId = 999_009;
		mockMatchPages(matchId, [matchHtml(1, 0), matchHtml(13, 13, true)]);
		const requests = mockDiscord();
		let failedArchives = 0;
		server.use(
			http.patch(`${DISCORD_API}/channels/900`, () => {
				failedArchives++;
				return HttpResponse.text('unavailable', { status: 503 });
			}),
		);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-archive-exhausted',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.disableRetryDelays();
		});
		await env.MATCH_TRACKER.create({
			id: 'test-archive-exhausted',
			params: { matchId },
		});

		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toMatchObject({ status: 'complete' });
		expect(failedArchives).toBe(4);
		expect(requests.filter(({ method }) => method === 'POST')).toHaveLength(2);
		expect(errorSpy).toHaveBeenCalledWith(
			expect.stringMatching(/hook-archive-0 failed after retries/),
		);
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
		expect(requests.map(({ method, path }) => [method, path])).toEqual([
			['POST', '/channels/100/threads'],
			['POST', '/channels/900/messages'],
			['PATCH', '/channels/900'],
		]);
		expect(requests[0]?.body).toMatchObject({
			applied_tags: [TAGS.Live],
			name: 'Team A vs Team B',
		});
		expect(JSON.stringify(requests[0]?.body.message)).toContain('Map 1 Complete');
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
		);
		mockDiscord();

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
