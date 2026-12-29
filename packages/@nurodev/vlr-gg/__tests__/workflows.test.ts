import { introspectWorkflowInstance } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test';

import {
	buildEventsPage,
	buildMatchesPage,
	buildMatchPage,
} from '#/tests/helpers/pages.ts';
import { buildWorkflow } from '#/tests/helpers/workflow.ts';
import { server } from '#/tests/mocks/server.mock.ts';
import { recorder } from '#/tests/worker.ts';
import type { ValorantWorkflowResult } from '#/workflows.ts';

const HOUR = 3_600_000;

let nextMatchId = 1_000;

beforeEach(() => {
	recorder.calls.length = 0;
	recorder.failures.clear();
	recorder.logs.length = 0;
	recorder.refusals.clear();
	recorder.workflow = null;
});

afterEach(() => {
	vi.useRealTimers();
});

function hoursAgo(hours: number): Date {
	return new Date(Date.now() - hours * HOUR);
}

function serveMatch(id: number, pages: Array<Response | string>): void {
	const queue = [...pages];
	server.use(
		http.get(`https://www.vlr.gg/${id}`, () => {
			const page = queue.length > 1 ? queue.shift() : queue[0];
			return typeof page === 'object' ? page.clone() : HttpResponse.html(page);
		}),
	);
}

function isResult(output: unknown): output is ValorantWorkflowResult {
	return (
		typeof output === 'object' &&
		output !== null &&
		('outcome' in output || 'started' in output)
	);
}

function readResult(output: unknown): ValorantWorkflowResult {
	if (!isResult(output)) {
		throw new Error('The run returned no result');
	}

	return output;
}

async function trackMatch(
	pages: Array<Response | string>,
	workflow: Workflow = env.TRACKER,
): Promise<ValorantWorkflowResult> {
	const matchId = nextMatchId++;
	serveMatch(matchId, pages);

	await using instance = await introspectWorkflowInstance(workflow, `match-${matchId}`);
	await instance.modify(async (modifier) => {
		await modifier.disableSleeps();
		await modifier.disableRetryDelays();
	});
	await workflow.create({
		id: `match-${matchId}`,
		params: {
			matchId,
		},
	});
	await instance.waitForStatus('complete');

	const output = await instance.getOutput();
	return readResult(output);
}

function serveLists(matches: Array<{ event: string; id: number }>): void {
	server.use(
		http.get('https://www.vlr.gg/matches', () =>
			HttpResponse.html(buildMatchesPage(matches)),
		),
		http.get('https://www.vlr.gg/events', ({ request }) => {
			const { searchParams } = new URL(request.url);
			return HttpResponse.html(
				buildEventsPage(searchParams.get('tier') === '60' ? ['VCT 2027'] : []),
			);
		}),
	);
}

async function discover(
	workflow: Workflow = env.TRACKER,
): Promise<ValorantWorkflowResult> {
	const id = crypto.randomUUID();
	await using instance = await introspectWorkflowInstance(workflow, id);
	await instance.modify(async (modifier) => modifier.disableRetryDelays());
	await workflow.create({
		id,
	});
	await instance.waitForStatus('complete');

	return readResult(await instance.getOutput());
}

async function waitForMatch(id: number, workflow: Workflow = env.TRACKER): Promise<void> {
	await vi.waitFor(async () => {
		const instance = await workflow.get(`match-${id}`);
		const { status } = await instance.status();
		if (status !== 'complete') {
			throw new Error(`The run is ${status}`);
		}
	});
}

function listCalls(): Array<string> {
	return recorder.calls.map((call) => call.text);
}

describe('the hooks of a match', () => {
	it('run in the order of the match, and pass on their state', async ({ expect }) => {
		const output = await trackMatch([
			buildMatchPage({
				note: '1h',
				time: hoursAgo(-1),
			}),
			buildMatchPage({
				note: 'live',
				time: hoursAgo(0),
			}),
			buildMatchPage({
				maps: [[1, 0], null],
				note: 'live',
				time: hoursAgo(0),
			}),
			buildMatchPage({
				maps: [[1, 0]],
				note: 'live',
				time: hoursAgo(0),
			}),
			buildMatchPage({
				maps: [[13, 5]],
				note: 'live',
				time: hoursAgo(0),
			}),
			buildMatchPage({
				maps: [
					[13, 5],
					[1, 1],
				],
				note: 'live',
				time: hoursAgo(0),
			}),
			buildMatchPage({
				maps: [
					[13, 5],
					[13, 11],
				],
				note: 'final',
				time: hoursAgo(1),
			}),
		]);

		expect(output).toMatchObject({
			outcome: 'completed',
		});
		expect(recorder.calls).toEqual([
			{
				state: null,
				text: 'start',
			},
			{
				state: 1,
				text: 'round 1 1-0',
			},
			{
				state: 2,
				text: 'round 1 13-5',
			},
			{
				state: 3,
				text: 'map 1',
			},
			{
				state: 4,
				text: 'round 2 1-1',
			},
			{
				state: 5,
				text: 'map 2',
			},
			{
				state: 6,
				text: 'complete completed',
			},
			{
				state: 7,
				text: 'end completed',
			},
		]);
	});

	it('run for the maps that ended before the tracking began', async ({ expect }) => {
		await trackMatch([
			buildMatchPage({
				maps: [
					[13, 5],
					[4, 2],
				],
				note: 'live',
				time: hoursAgo(1),
			}),
			buildMatchPage({
				maps: [
					[13, 5],
					[13, 2],
				],
				note: 'final',
				time: hoursAgo(1),
			}),
		]);

		expect(listCalls()).toEqual([
			'start',
			'round 2 4-2',
			'map 1',
			'map 2',
			'complete completed',
			'end completed',
		]);
	});

	it('run once for a map in overtime, when a team leads by two', async ({ expect }) => {
		await trackMatch([
			buildMatchPage({
				maps: [[13, 12]],
				note: 'live',
				time: hoursAgo(1),
			}),
			buildMatchPage({
				maps: [[14, 12]],
				note: 'live',
				time: hoursAgo(1),
			}),
			buildMatchPage({
				maps: [[14, 12]],
				note: 'final',
				time: hoursAgo(1),
			}),
		]);

		expect(listCalls()).toEqual([
			'start',
			'round 1 13-12',
			'round 1 14-12',
			'map 1',
			'complete completed',
			'end completed',
		]);
	});

	it('run without a map for a forfeit', async ({ expect }) => {
		const output = await trackMatch([
			buildMatchPage({
				maps: [[0, 0]],
				note: 'forfeit',
				time: hoursAgo(1),
			}),
		]);

		expect(output).toMatchObject({
			outcome: 'forfeited',
		});
		expect(listCalls()).toEqual(['complete forfeited', 'end forfeited']);
	});

	it('run only at the end for a cancelled match', async ({ expect }) => {
		const output = await trackMatch([
			buildMatchPage({
				note: 'cancelled',
				time: hoursAgo(1),
			}),
		]);

		expect(output).toMatchObject({
			outcome: 'cancelled',
		});
		expect(listCalls()).toEqual(['end cancelled']);
	});

	it('can all be left out', async ({ expect }) => {
		const output = await trackMatch(
			[
				buildMatchPage({
					note: '-',
					time: hoursAgo(1),
				}),
				buildMatchPage({
					maps: [[1, 0]],
					note: 'live',
					time: hoursAgo(1),
				}),
				buildMatchPage({
					maps: [[13, 0]],
					note: 'final',
					time: hoursAgo(1),
				}),
			],
			env.QUIET_TRACKER,
		);

		expect(output).toMatchObject({
			outcome: 'completed',
		});
	});
});

describe('a delayed match', () => {
	it('is reported once for each time it is scheduled for', async ({ expect }) => {
		await trackMatch([
			buildMatchPage({
				note: '-',
				time: hoursAgo(2),
			}),
			buildMatchPage({
				note: '-',
				time: hoursAgo(2),
			}),
			buildMatchPage({
				note: '1h',
				time: hoursAgo(-1),
			}),
			buildMatchPage({
				note: '-',
				time: hoursAgo(1),
			}),
			buildMatchPage({
				note: 'final',
				time: hoursAgo(1),
			}),
		]);

		expect(listCalls()).toEqual([
			'delayed',
			'delayed',
			'complete completed',
			'end completed',
		]);
	});
});

describe('a hook that fails', () => {
	it('runs again, with the same state', async ({ expect }) => {
		recorder.failures.set('start', 2);

		await trackMatch([
			buildMatchPage({
				note: 'live',
				time: hoursAgo(1),
			}),
			buildMatchPage({
				note: 'final',
				time: hoursAgo(1),
			}),
		]);

		expect(recorder.logs).toEqual([]);
		expect(recorder.calls).toEqual([
			{
				state: null,
				text: 'start',
			},
			{
				state: null,
				text: 'start',
			},
			{
				state: null,
				text: 'start',
			},
			{
				state: 1,
				text: 'complete completed',
			},
			{
				state: 2,
				text: 'end completed',
			},
		]);
	});

	it('is logged after its retries, and the tracking goes on', async ({ expect }) => {
		recorder.failures.set('start', Number.POSITIVE_INFINITY);

		const output = await trackMatch([
			buildMatchPage({
				note: 'live',
				time: hoursAgo(1),
			}),
			buildMatchPage({
				note: 'final',
				time: hoursAgo(1),
			}),
		]);

		expect(output).toMatchObject({
			outcome: 'completed',
		});
		expect(listCalls()).toEqual([
			...Array.from(
				{
					length: 6,
				},
				() => 'start',
			),
			'complete completed',
			'end completed',
		]);
		expect(recorder.logs).toMatchObject([
			{
				hook: 'onMatchStart',
				message: 'A hook failed after its retries',
			},
		]);
	});

	it('is logged without a retry when its request was refused for good', async ({
		expect,
	}) => {
		recorder.refusals.add('start');

		const output = await trackMatch([
			buildMatchPage({
				note: 'live',
				time: hoursAgo(1),
			}),
			buildMatchPage({
				note: 'final',
				time: hoursAgo(1),
			}),
		]);

		expect(output).toMatchObject({
			outcome: 'completed',
		});
		expect(listCalls()).toEqual(['start', 'complete completed', 'end completed']);
		expect(recorder.logs).toMatchObject([
			{
				hook: 'onMatchStart',
			},
		]);
	});
});

describe('a page that cannot be read', () => {
	it('does not end the tracking', async ({ expect }) => {
		const output = await trackMatch([
			new Response(null, {
				status: 503,
			}),
			new Response(null, {
				headers: {
					'Retry-After': '60',
				},
				status: 429,
			}),
			new Response(null, {
				headers: {
					'Retry-After': 'soon',
				},
				status: 429,
			}),
			'<p>Checking your browser</p>',
			buildMatchPage({
				note: 'final',
				time: hoursAgo(1),
			}),
		]);

		expect(output).toMatchObject({
			outcome: 'completed',
		});
		expect(listCalls()).toEqual(['complete completed', 'end completed']);
	});
});

describe('a match without a result', () => {
	it.for([
		{
			calls: ['delayed', 'end unresolved'],
			hours: 73,
			note: '-',
			when: 'three days after its time',
		},
		{
			calls: ['end unresolved'],
			hours: 25,
			note: 'live',
			when: 'when its page was forgotten while live',
		},
	])('is given up $when', async ({ calls, hours, note }, { expect }) => {
		const output = await trackMatch([
			buildMatchPage({
				note,
				time: hoursAgo(hours),
			}),
		]);

		expect(output).toMatchObject({
			outcome: 'unresolved',
		});
		expect(listCalls()).toEqual(calls);
	});

	it('is given up without a hook when no poll could read it', async ({ expect }) => {
		vi.useFakeTimers({
			toFake: ['Date'],
		});
		const matchId = nextMatchId;
		const tracked = trackMatch([
			new Response(null, {
				status: 404,
			}),
		]);
		await vi.waitFor(async () => env.TRACKER.get(`match-${matchId}`));
		vi.setSystemTime(Date.now() + 73 * HOUR);

		const output = await tracked;
		expect(output).toEqual({
			matchId,
			outcome: 'unresolved',
		});
		expect(listCalls()).toEqual([]);
	});
});

describe('a run without a match', () => {
	it('tracks the matches of its tier that pass the filter', async ({ expect }) => {
		serveMatch(1, [
			buildMatchPage({
				note: 'final',
				time: hoursAgo(1),
			}),
		]);

		serveLists([
			{
				event: 'VCT 2027',
				id: 1,
			},
			{
				event: 'VCT 2027',
				id: 666,
			},
			{
				event: 'Another Cup',
				id: 2,
			},
		]);
		const output = await discover();

		expect(output).toEqual({
			restarted: [],
			started: [1],
		});
		await waitForMatch(1);
		expect(listCalls()).toEqual(['complete completed', 'end completed']);
	});

	it('leaves a match alone that is tracked already', async ({ expect }) => {
		serveMatch(3, [
			buildMatchPage({
				note: 'final',
				time: hoursAgo(1),
			}),
		]);
		serveMatch(4, [
			buildMatchPage({
				note: 'final',
				time: hoursAgo(1),
			}),
		]);
		serveLists([
			{
				event: 'VCT 2027',
				id: 3,
			},
		]);
		await discover();
		await waitForMatch(3);

		serveLists([
			{
				event: 'VCT 2027',
				id: 3,
			},
			{
				event: 'VCT 2027',
				id: 4,
			},
		]);
		const output = await discover();
		expect(output).toEqual({
			restarted: [],
			started: [4],
		});
		await waitForMatch(4);
	});

	it('restarts the tracking of a match that was stopped', async ({ expect }) => {
		serveMatch(5, [
			buildMatchPage({
				note: '7d',
				time: hoursAgo(-168),
			}),
		]);
		serveLists([
			{
				event: 'VCT 2027',
				id: 5,
			},
		]);
		await discover();
		const instance = await env.TRACKER.get('match-5');
		await instance.terminate();

		const output = await discover();
		expect(output).toEqual({
			restarted: [5],
			started: [],
		});

		await instance.terminate();
	});

	it('starts nothing when no match fits', async ({ expect }) => {
		serveLists([
			{
				event: 'Another Cup',
				id: 6,
			},
		]);
		const output = await discover();
		expect(output).toEqual({
			restarted: [],
			started: [],
		});
	});

	it('tracks every match without a tier', async ({ expect }) => {
		serveMatch(7, [
			buildMatchPage({
				note: 'final',
				time: hoursAgo(1),
			}),
		]);

		serveLists([
			{
				event: 'Another Cup',
				id: 7,
			},
		]);
		const output = await discover(env.QUIET_TRACKER);
		expect(output).toEqual({
			restarted: [],
			started: [7],
		});
		await waitForMatch(7, env.QUIET_TRACKER);
	});

	it('tries again when the site or the binding fails', async ({ expect }) => {
		const attempts = {
			batches: 0,
			pages: 0,
		};
		recorder.workflow = buildWorkflow({
			createBatch: async ({ instances }: { instances: Array<object> }) => {
				attempts.batches += 1;
				if (attempts.batches === 1) throw new Error('rate limited');
				return {
					created: instances,
					errors: [],
				};
			},
		});
		serveLists([
			{
				event: 'VCT 2027',
				id: 8,
			},
		]);
		server.use(
			http.get(
				'https://www.vlr.gg/matches',
				() => {
					attempts.pages += 1;
					return new HttpResponse(null, {
						status: 503,
					});
				},
				{
					once: true,
				},
			),
		);

		const output = await discover();
		expect(output).toEqual({
			restarted: [],
			started: [8],
		});
		expect(attempts).toEqual({
			batches: 2,
			pages: 1,
		});
	});
});
