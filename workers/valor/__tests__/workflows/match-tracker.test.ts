import { introspectWorkflowInstance } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import MATCH_DETAIL_HTML from '../../../../packages/@vlr-gg/parser/__tests__/fixtures/html/match-detail.html?raw';
import { server } from '../mocks/server';

const COMPLETED_MATCH_ID = 608883;
const WEBHOOK_URL = 'https://discord.com/api/webhooks/test/test';
const MESSAGE_URL = `${WEBHOOK_URL}/messages/:messageId`;
const THREAD_URL =
	'https://discord.com/api/v10/channels/9000/messages/:messageId/threads';

interface DiscordRequest {
	body: Record<string, unknown>;
	method: string;
	url: URL;
}

interface MapSnapshot {
	name?: string;
	omit?: boolean;
	team1?: number;
	team2?: number;
}

let requests: Array<DiscordRequest>;
let threadRequests: Array<DiscordRequest>;
let messageSequence: number;

async function recordRequest(
	request: Pick<Request, 'json' | 'method' | 'url'>,
): Promise<DiscordRequest> {
	return {
		body: (await request.json()) as Record<string, unknown>,
		method: request.method,
		url: new URL(request.url),
	};
}

function text(request: DiscordRequest | undefined): string {
	return JSON.stringify(request?.body.components);
}

// VLR's data-utc-ts contains Eastern time, not UTC.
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
						<div class="match-header-vs-note">Bo3</div>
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

function matchHtml(
	maps: Array<MapSnapshot>,
	status = 'live',
	series: [number, number] = [0, 0],
): string {
	const mapsHtml = maps
		.map((map, index) => {
			// A missing header makes the parser omit this map while keeping later indices.
			if (map.omit)
				return `<div class="vm-stats-game" data-game-id="${index + 1}"></div>`;
			return `
				<div class="vm-stats-game" data-game-id="${index + 1}">
					<div class="vm-stats-game-header">
						<div class="map"><span>${map.name ?? 'TBD'}</span></div>
						<div class="team"><div class="score">${map.team1 ?? ''}</div></div>
						<div class="team mod-right"><div class="score">${map.team2 ?? ''}</div></div>
					</div>
				</div>
			`;
		})
		.join('');
	return liveMatchHtml('')
		.replace('>live</div>', `>${status}</div>`)
		.replace('<span>0</span>', `<span>${series[0]}</span>`)
		.replace(':</span><span>0</span>', `:</span><span>${series[1]}</span>`)
		.replace('</body>', `${mapsHtml}</body>`);
}

function mockSnapshots(matchId: number, snapshots: Array<string>): { fetches: number } {
	const counter = { fetches: 0 };
	server.use(
		http.get(`https://www.vlr.gg/${matchId}`, () => {
			const html = snapshots[counter.fetches++];
			return html === undefined
				? HttpResponse.html('unexpected poll', { status: 500 })
				: HttpResponse.html(html);
		}),
	);
	return counter;
}

describe('MatchTrackerWorkflow', () => {
	beforeEach(() => {
		requests = [];
		threadRequests = [];
		messageSequence = 1000;
		server.use(
			http.get(MESSAGE_URL, () => HttpResponse.json({ channel_id: '9000' })),
			http.post(THREAD_URL, async ({ request, params }) => {
				threadRequests.push(await recordRequest(request));
				return HttpResponse.json({ id: params.messageId });
			}),
			http.post(WEBHOOK_URL, async ({ request }) => {
				requests.push(await recordRequest(request));
				return HttpResponse.json({ id: String(++messageSequence) });
			}),
			http.patch(MESSAGE_URL, async ({ request, params }) => {
				requests.push(await recordRequest(request));
				return HttpResponse.json({ id: params.messageId });
			}),
		);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('creates the summary, thread, planned maps and final for an already-completed match without pinging', async () => {
		server.use(
			http.get(`https://www.vlr.gg/${COMPLETED_MATCH_ID}`, () =>
				HttpResponse.html(MATCH_DETAIL_HTML),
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
		expect(await instance.getOutput()).toMatchObject({
			data: { id: COMPLETED_MATCH_ID },
			status: 'complete',
		});
		expect(requests.map((request) => request.method)).toEqual([
			'POST',
			'POST',
			'POST',
			'POST',
			'POST',
		]);
		expect(threadRequests).toHaveLength(1);
		expect(threadRequests[0]?.url.pathname).toBe(
			'/api/v10/channels/9000/messages/1001/threads',
		);
		expect(requests[0]?.url.searchParams.has('thread_id')).toBe(false);
		for (const request of requests.slice(1))
			expect(request.url.searchParams.get('thread_id')).toBe('1001');
		for (const request of requests)
			expect(request.body.allowed_mentions).toEqual({ parse: [] });
		expect(text(requests.at(-1))).toContain('Match Complete');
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
		expect((await instance.getError()).message).toMatch(/503/);
		expect(requests).toHaveLength(0);
	});

	it('uses the same layout for an initially forfeited match with unplayed placeholders and no ping', async () => {
		const matchId = 999_002;
		mockSnapshots(matchId, [matchHtml([], 'final (forfeit)', [1, 0])]);
		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-forfeit',
		);
		await env.MATCH_TRACKER.create({ id: 'test-forfeit', params: { matchId } });
		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toMatchObject({
			data: { status: 'forfeited' },
			status: 'forfeited',
		});
		expect(requests).toHaveLength(5);
		expect(threadRequests).toHaveLength(1);
		for (const request of requests) {
			expect(request.body).toMatchObject({
				allowed_mentions: { parse: [] },
				components: expect.any(Array),
				flags: 32768,
			});
			expect(request.body).not.toHaveProperty('embeds');
			expect(request.body).not.toHaveProperty('content');
		}
		for (const map of requests.slice(1, 4)) expect(text(map)).toMatch(/Not Played/i);
		expect(text(requests.at(-1))).toContain('Match Forfeited');
	});

	it('keeps one message per planned map through a live lifecycle, finalizing the last and unplayed map before the final POST', async () => {
		const matchId = 999_004;
		const first = { name: 'Haven', team1: 1, team2: 0 };
		const waiting = { name: 'Ascent' };
		const counter = mockSnapshots(matchId, [
			matchHtml([first, waiting]),
			matchHtml([{ ...first, team1: 2 }, waiting]),
			matchHtml(
				[
					{ ...first, team1: 13, team2: 2 },
					{ ...waiting, team1: 1, team2: 0 },
				],
				'live',
				[1, 0],
			),
			matchHtml(
				[
					{ ...first, team1: 13, team2: 2 },
					{ ...waiting, team1: 13, team2: 5 },
				],
				'final',
				[2, 0],
			),
		]);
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
		expect(counter.fetches).toBe(4);
		const posts = requests.filter((request) => request.method === 'POST');
		expect(posts).toHaveLength(5);
		expect(posts[0]?.body).toMatchObject({
			allowed_mentions: { parse: ['everyone'] },
			components: expect.arrayContaining([{ content: '@here', type: 10 }]),
		});
		expect(posts[0]?.url.searchParams.has('thread_id')).toBe(false);
		expect(text(posts[1])).toContain('Haven');
		expect(text(posts[2])).toContain('Ascent');
		expect(text(posts[3])).toContain('Map 3');
		expect(text(posts[3])).toMatch(/Waiting/i);
		expect(text(posts[4])).toContain('Match Complete');
		for (const post of posts.slice(1)) {
			expect(post.url.searchParams.get('thread_id')).toBe('1001');
			expect(post.body.allowed_mentions).toEqual({ parse: [] });
			expect(text(post)).not.toContain('@here');
		}
		for (const request of requests) {
			expect(request.url.searchParams.get('with_components')).toBe('true');
			expect(request.body).toMatchObject({
				components: expect.any(Array),
				flags: 32768,
			});
		}
		const patches = requests.filter((request) => request.method === 'PATCH');
		expect(
			patches.some(
				(patch) =>
					patch.url.pathname.endsWith('/1002') && text(patch).includes('2-0'),
			),
		).toBe(true);
		for (const patch of patches) {
			const isSummary = patch.url.pathname.endsWith('/1001');
			expect(patch.url.searchParams.get('thread_id')).toBe(
				isSummary ? null : '1001',
			);
			expect(patch.body).toMatchObject({
				allowed_mentions: { parse: [] },
				content: null,
				embeds: null,
			});
			expect(text(patch)).not.toContain('@here');
		}
		const finalMap2 = patches
			.filter((patch) => patch.url.pathname.endsWith('/1003'))
			.at(-1);
		const finalMap3 = patches
			.filter((patch) => patch.url.pathname.endsWith('/1004'))
			.at(-1);
		expect(text(finalMap2)).toContain('Complete');
		expect(text(finalMap2)).toContain('13-5');
		expect(text(finalMap3)).toMatch(/Not Played/i);
		expect(requests.at(-1)).toBe(posts[4]);
		expect(requests.indexOf(finalMap2!)).toBeLessThan(requests.length - 1);
		expect(requests.indexOf(finalMap3!)).toBeLessThan(requests.length - 1);
	});

	it('updates metadata and score corrections at unchanged total rounds, but skips identical snapshots', async () => {
		const matchId = 999_005;
		const initial = matchHtml([{ name: 'TBD', team1: 2, team2: 1 }]);
		const corrected = matchHtml([{ name: 'Haven', team1: 1, team2: 2 }]);
		mockSnapshots(matchId, [
			initial,
			initial,
			corrected,
			corrected,
			matchHtml([{ name: 'Haven', team1: 5, team2: 13 }], 'final', [0, 2]),
		]);
		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-corrections',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.disableRetryDelays();
		});
		await env.MATCH_TRACKER.create({ id: 'test-corrections', params: { matchId } });
		await instance.waitForStatus('complete');
		const initialRender = (await instance.waitForStepResult({
			name: 'render-initial',
		})) as {
			maps: Array<{ fingerprint: string }>;
			summary: { fingerprint: string };
		};
		const repeatedRender = (await instance.waitForStepResult({
			name: 'render-0',
		})) as typeof initialRender;
		expect(initialRender.summary.fingerprint).toBe(
			repeatedRender.summary.fingerprint,
		);
		expect(initialRender.maps.map((map) => map.fingerprint)).toEqual(
			repeatedRender.maps.map((map) => map.fingerprint),
		);
		for (const message of [initialRender.summary, ...initialRender.maps])
			expect(message.fingerprint).not.toMatch(/Updated <t:\d+:t>/);
		const patches = requests.filter(
			(request) =>
				request.method === 'PATCH' && request.url.pathname.endsWith('/1002'),
		);
		expect(patches).toHaveLength(2);
		expect(text(patches[0])).toContain('Haven');
		expect(text(patches[0])).toContain('1-2');
		expect(text(patches[1])).toContain('5-13');
		expect(requests.filter((request) => request.method === 'POST')).toHaveLength(5);
	});

	it('updates late player stats on a known map even when round totals are unchanged', async () => {
		const matchId = 999_012;
		const initial = MATCH_DETAIL_HTML.replace(
			/data-utc-ts="[^"]*"/g,
			'data-utc-ts=""',
		).replace('>final</div>', '>live</div>');
		const corrected = initial.replace('>310</span', '>330</span');
		mockSnapshots(matchId, [
			initial,
			corrected,
			corrected.replace('>live</div>', '>final</div>'),
		]);
		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-player-correction',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.disableRetryDelays();
		});
		await env.MATCH_TRACKER.create({
			id: 'test-player-correction',
			params: { matchId },
		});
		await instance.waitForStatus('complete');
		const mapPatch = requests.find(
			(request) =>
				request.method === 'PATCH' && request.url.pathname.endsWith('/1002'),
		);
		expect(text(mapPatch)).toContain('330');
		const summaries = requests.filter(
			(request) =>
				request.url.pathname.endsWith('/1001') || request === requests[0],
		);
		for (const summary of summaries) {
			expect(text(summary)).not.toContain('sanoj');
			expect(text(summary)).not.toContain('ACS');
		}
	});

	it.each(['live', 'final'])(
		'waits while upcoming and creates the layout on the first %s snapshot',
		async (status) => {
			const matchId = 999_013;
			const planned = [{ name: 'Haven' }, { name: 'Ascent' }];
			const terminal = matchHtml(
				[{ name: 'Haven', team1: 13, team2: 5 }],
				'final',
				[2, 0],
			);
			const snapshots = [
				matchHtml(planned, 'upcoming'),
				status === 'live' ? matchHtml([]) : terminal,
			];
			if (status === 'live') snapshots.push(terminal);
			mockSnapshots(matchId, snapshots);
			await using instance = await introspectWorkflowInstance(
				env.MATCH_TRACKER,
				`test-upcoming-${status}`,
			);
			await instance.modify(async (m) => {
				await m.disableSleeps();
				await m.disableRetryDelays();
			});
			await env.MATCH_TRACKER.create({
				id: `test-upcoming-${status}`,
				params: { matchId },
			});
			await instance.waitForStatus('complete');
			expect(requests.filter((request) => request.method === 'POST')).toHaveLength(
				5,
			);
			expect(requests[0]?.body.allowed_mentions).toEqual({
				parse: status === 'live' ? ['everyone'] : [],
			});
			expect(text(requests[2])).toContain('Ascent');
			expect(threadRequests).toHaveLength(1);
		},
	);

	it('retains omitted earlier maps and updates every map when polls skip map transitions', async () => {
		const matchId = 999_006;
		mockSnapshots(matchId, [
			matchHtml([{ name: 'Haven', team1: 3, team2: 1 }]),
			matchHtml(
				[
					{ name: 'Haven', team1: 13, team2: 2 },
					{ name: 'Ascent', team1: 13, team2: 4 },
					{ name: 'Bind', team1: 1, team2: 0 },
				],
				'live',
				[1, 1],
			),
			matchHtml(
				[{ omit: true }, { omit: true }, { name: 'Bind', team1: 13, team2: 5 }],
				'final',
				[2, 1],
			),
		]);
		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-omitted-maps',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.disableRetryDelays();
		});
		await env.MATCH_TRACKER.create({ id: 'test-omitted-maps', params: { matchId } });
		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toMatchObject({
			data: {
				maps: [
					{ mapName: 'Haven', mapNumber: 1, team1Score: { total: 13 } },
					{ mapName: 'Ascent', mapNumber: 2, team1Score: { total: 13 } },
					{ mapName: 'Bind', mapNumber: 3, team1Score: { total: 13 } },
				],
			},
		});
		for (const id of ['1002', '1003', '1004'])
			expect(
				requests.some(
					(request) =>
						request.method === 'PATCH' &&
						request.url.pathname.endsWith(`/${id}`),
				),
			).toBe(true);
		expect(text(requests.at(-1))).toContain('Haven');
		expect(text(requests.at(-1))).toContain('Ascent');
		expect(text(requests.at(-1))).toContain('Bind');
	});

	it('finalizes a cancellation mid-series with interrupted and unplayed maps and no new ping', async () => {
		const matchId = 999_007;
		mockSnapshots(matchId, [
			matchHtml(
				[
					{ name: 'Haven', team1: 13, team2: 2 },
					{ name: 'Ascent', team1: 4, team2: 3 },
				],
				'live',
				[1, 0],
			),
			matchHtml([], 'cancelled', [1, 0]),
		]);
		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-cancelled-live',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.disableRetryDelays();
		});
		await env.MATCH_TRACKER.create({
			id: 'test-cancelled-live',
			params: { matchId },
		});
		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toMatchObject({ status: 'cancelled' });
		expect(
			text(
				requests
					.filter(
						(request) =>
							request.method === 'PATCH' &&
							request.url.pathname.endsWith('/1003'),
					)
					.at(-1),
			),
		).toMatch(/Interrupted/i);
		expect(
			text(
				requests
					.filter(
						(request) =>
							request.method === 'PATCH' &&
							request.url.pathname.endsWith('/1004'),
					)
					.at(-1),
			),
		).toMatch(/Not Played/i);
		expect(text(requests.at(-1))).toContain('Match Cancelled');
		expect(requests.at(-1)?.url.searchParams.get('thread_id')).toBe('1001');
		for (const request of requests.slice(1))
			expect(request.body.allowed_mentions).toEqual({ parse: [] });
	});

	it('does not notify for an initially cancelled match', async () => {
		const matchId = 999_008;
		mockSnapshots(matchId, [matchHtml([], 'cancelled')]);
		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-cancelled-initial',
		);
		await env.MATCH_TRACKER.create({
			id: 'test-cancelled-initial',
			params: { matchId },
		});
		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toMatchObject({ status: 'cancelled' });
		expect(requests).toHaveLength(0);
		expect(threadRequests).toHaveLength(0);
	});

	it('uses cached creation results to restore summary, thread and map IDs without running callbacks', async () => {
		const matchId = 999_009;
		mockSnapshots(matchId, [
			matchHtml([{ name: 'Haven', team1: 1, team2: 0 }]),
			matchHtml([{ name: 'Haven', team1: 13, team2: 5 }], 'final', [2, 0]),
		]);
		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-cached-creation',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.disableRetryDelays();
			await m.mockStepResult({ name: 'summary-create-initial' }, '7001');
			await m.mockStepResult({ name: 'thread-create-initial' }, '7001');
			for (const mapNumber of [1, 2, 3])
				await m.mockStepResult(
					{ name: `map-create-initial-${mapNumber}` },
					String(7001 + mapNumber),
				);
		});
		await env.MATCH_TRACKER.create({
			id: 'test-cached-creation',
			params: { matchId },
		});
		await instance.waitForStatus('complete');
		expect(threadRequests).toHaveLength(0);
		expect(requests.filter((request) => request.method === 'POST')).toHaveLength(1);
		for (const id of ['7001', '7002', '7003', '7004'])
			expect(
				requests.some(
					(request) =>
						request.method === 'PATCH' &&
						request.url.pathname.endsWith(`/${id}`),
				),
			).toBe(true);
		for (const request of requests.filter(
			(entry) => !entry.url.pathname.endsWith('/7001'),
		))
			expect(request.url.searchParams.get('thread_id')).toBe('7001');
	});

	it.each(['summary', 'thread', 'map', 'edit', 'final'])(
		'retries a failed %s mutation without recreating successful messages',
		async (operation) => {
			const matchId = 999_010;
			mockSnapshots(matchId, [
				matchHtml([{ name: 'Haven', team1: 1, team2: 0 }]),
				matchHtml([{ name: 'Haven', team1: 13, team2: 5 }], 'final', [2, 0]),
			]);
			let failures = 0;
			let attempts = 0;
			if (operation === 'thread') {
				server.use(
					http.post(THREAD_URL, async ({ request, params }) => {
						attempts++;
						if (failures++ === 0)
							return HttpResponse.json(
								{ message: 'retry thread' },
								{ status: 503 },
							);
						threadRequests.push(await recordRequest(request));
						return HttpResponse.json({ id: params.messageId });
					}),
				);
			} else if (operation === 'edit') {
				server.use(
					http.patch(MESSAGE_URL, async ({ request, params }) => {
						if (params.messageId === '1002') {
							attempts++;
							if (failures++ === 0)
								return HttpResponse.json(
									{ message: 'retry edit' },
									{ status: 503 },
								);
						}
						requests.push(await recordRequest(request));
						return HttpResponse.json({ id: params.messageId });
					}),
				);
			} else {
				server.use(
					http.post(WEBHOOK_URL, async ({ request }) => {
						const entry = await recordRequest(request);
						const isTarget =
							operation === 'summary'
								? !entry.url.searchParams.has('thread_id')
								: operation === 'map'
									? entry.url.searchParams.has('thread_id') &&
										messageSequence === 1002
									: text(entry).includes('Match Complete');
						if (isTarget) {
							attempts++;
							if (failures++ === 0)
								return HttpResponse.json(
									{ message: 'retry post' },
									{ status: 503 },
								);
						}
						requests.push(entry);
						return HttpResponse.json({ id: String(++messageSequence) });
					}),
				);
			}
			const instanceId = `test-retry-${operation}`;
			await using instance = await introspectWorkflowInstance(
				env.MATCH_TRACKER,
				instanceId,
			);
			await instance.modify(async (m) => {
				await m.disableSleeps();
				await m.disableRetryDelays();
			});
			await env.MATCH_TRACKER.create({ id: instanceId, params: { matchId } });
			await instance.waitForStatus('complete');
			expect(attempts).toBe(2);
			expect(requests.filter((request) => request.method === 'POST')).toHaveLength(
				5,
			);
			expect(threadRequests).toHaveLength(1);
			expect(text(requests.at(-1))).toContain('Match Complete');
		},
	);

	it('does not post a final summary when a map edit exhausts retries', async () => {
		const matchId = 999_011;
		mockSnapshots(matchId, [
			matchHtml([{ name: 'Haven', team1: 1, team2: 0 }]),
			matchHtml([{ name: 'Haven', team1: 13, team2: 5 }], 'final', [2, 0]),
		]);
		let attempts = 0;
		server.use(
			http.patch(MESSAGE_URL, async ({ request, params }) => {
				if (params.messageId === '1002') {
					attempts++;
					return HttpResponse.json({ message: 'cannot edit' }, { status: 503 });
				}
				requests.push(await recordRequest(request));
				return HttpResponse.json({ id: params.messageId });
			}),
		);
		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-edit-exhausted',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.disableRetryDelays();
		});
		await env.MATCH_TRACKER.create({
			id: 'test-edit-exhausted',
			params: { matchId },
		});
		await instance.waitForStatus('errored');
		expect(attempts).toBe(4);
		expect((await instance.getError()).message).toContain('503');
		expect(requests.filter((request) => request.method === 'POST')).toHaveLength(4);
	});

	it('recovers from a 429 with Retry-After and still completes', async () => {
		const matchId = 999_003;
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
		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-retry-after',
		);
		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.disableRetryDelays();
		});
		await env.MATCH_TRACKER.create({ id: 'test-retry-after', params: { matchId } });
		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toMatchObject({ status: 'complete' });
		expect(fetches).toBe(3);
	});

	it('exits with status stale when a live match is scheduled long ago', async () => {
		const matchId = 999_001;
		mockSnapshots(matchId, [liveMatchHtml('2024-01-01 12:00:00')]);
		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			'test-stale',
		);
		await env.MATCH_TRACKER.create({ id: 'test-stale', params: { matchId } });
		await instance.waitForStatus('complete');
		expect(await instance.getOutput()).toEqual({ data: null, status: 'stale' });
		expect(requests).toHaveLength(0);
	});
});
