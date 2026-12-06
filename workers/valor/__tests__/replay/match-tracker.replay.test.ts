import type { WorkflowEvent } from 'cloudflare:workers';
import {
	afterAll,
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vite-plus/test';

import { server } from '#/tests/mocks/server.ts';
import { runWorkflow } from '#/tests/replay/engine.ts';
import type { EngineFaults, EngineRun } from '#/tests/replay/engine.ts';
import { fakeForum, serveTimeline, TAGS } from '#/tests/replay/fakes.ts';
import type {
	DiscordFault,
	Forum,
	MatchPage,
	TimelinePhase,
} from '#/tests/replay/fakes.ts';
import { MatchTrackerWorkflow } from '#/workflows/match-tracker.workflow.ts';

const MINUTE = 60 * 1000;

const SCHEDULED_AT = Date.UTC(2026, 0, 15, 20, 0, 0);

const MATCH_ID = 424_242;

// The slow-poll interval plus room for retries: how late a start ping may be.
const MAX_PING_LATENCY_MS = 6 * MINUTE;

// VLR.gg politeness: at most this many page loads in any one-minute window.
const MAX_FETCHES_PER_MINUTE = 3;

type Outcome = 'complete' | 'forfeited';

interface Scenario {
	dispatchAt: number;
	finishedMaps: Array<number>;
	liveAt: number | null;
	name: string;
	outcome: Outcome;
	timeline: Array<TimelinePhase>;
}

const UPCOMING: MatchPage = { maps: [], note: null };

function live(...maps: Array<[number, number]>): MatchPage {
	return { maps, note: 'live' };
}

function phase(minute: number, page: MatchPage): TimelinePhase {
	return { at: SCHEDULED_AT + minute * MINUTE, page };
}

function liveSeries(startMinute: number): Array<TimelinePhase> {
	return [
		phase(-24 * 60, UPCOMING),
		phase(startMinute, live([1, 0])),
		phase(startMinute + 2, live([5, 3])),
		phase(startMinute + 4, live([13, 8], [1, 0])),
		phase(startMinute + 6, live([13, 8], [6, 4])),
		phase(startMinute + 8, {
			maps: [
				[13, 8],
				[13, 10],
			],
			note: 'final',
		}),
	];
}

const SCENARIOS: Array<Scenario> = [
	{
		dispatchAt: SCHEDULED_AT - 60 * MINUTE,
		finishedMaps: [1],
		liveAt: SCHEDULED_AT,
		name: 'starts on time',
		outcome: 'complete',
		timeline: liveSeries(0),
	},
	{
		dispatchAt: SCHEDULED_AT - 60 * MINUTE,
		finishedMaps: [1],
		liveAt: SCHEDULED_AT - 20 * MINUTE,
		name: 'starts 20 minutes early',
		outcome: 'complete',
		timeline: liveSeries(-20),
	},
	{
		dispatchAt: SCHEDULED_AT - 60 * MINUTE,
		finishedMaps: [1],
		liveAt: SCHEDULED_AT + 40 * MINUTE,
		name: 'starts 40 minutes late',
		outcome: 'complete',
		timeline: liveSeries(40),
	},
	{
		dispatchAt: SCHEDULED_AT,
		finishedMaps: [1],
		liveAt: SCHEDULED_AT - MINUTE,
		name: 'is already live when dispatched',
		outcome: 'complete',
		timeline: liveSeries(-1),
	},
	{
		dispatchAt: SCHEDULED_AT - 60 * MINUTE,
		finishedMaps: [],
		liveAt: null,
		name: 'is forfeited before it starts',
		outcome: 'forfeited',
		timeline: [
			phase(-24 * 60, UPCOMING),
			phase(-10, { maps: [], note: 'final (forfeit)' }),
		],
	},
];

interface Trial {
	fetches: Array<number>;
	forum: Forum;
	run: EngineRun<Awaited<ReturnType<MatchTrackerWorkflow['run']>>>;
}

async function track(
	scenario: Scenario,
	faults: EngineFaults & { failDiscordWrite: DiscordFault | null },
): Promise<Trial> {
	server.resetHandlers();
	vi.setSystemTime(scenario.dispatchAt);
	const fetches = serveTimeline(MATCH_ID, SCHEDULED_AT, scenario.timeline);
	const forum = fakeForum(faults.failDiscordWrite);
	// Workerd only constructs entrypoints itself; `run()` reads nothing else from `this`.
	const workflow = Object.create(
		MatchTrackerWorkflow.prototype,
	) as MatchTrackerWorkflow;
	const event = {
		instanceId: 'replay',
		payload: { matchId: MATCH_ID, tier: 'vct' },
		timestamp: new Date(scenario.dispatchAt),
	} as WorkflowEvent<{ matchId: number; tier: 'vct' }>;
	const run = await runWorkflow((step) => workflow.run(event, step), faults);
	return { fetches, forum, run };
}

function formatOffset(at: number): string {
	const minutes = (at - SCHEDULED_AT) / MINUTE;
	return `T${minutes >= 0 ? '+' : ''}${minutes.toFixed(1)}m`;
}

// The counterexample, told as what a reader of the Discord forum would see.
function describeForum({ forum }: Trial): string {
	const lines = forum.threads.flatMap((thread, index) => [
		`thread ${index + 1} tags=[${thread.tags.join(',')}] archived=${thread.archived}`,
		...thread.messages.map(
			(message) =>
				`  ${formatOffset(message.postedAt)} ${message.pingsHere ? '@here ' : ''}${
					/-# ([^|]+) \|/.exec(message.components)?.[1] ?? 'message'
				}`,
		),
	]);
	if (forum.failed.length > 0) lines.push(`failed writes: ${forum.failed.join(', ')}`);
	return lines.join('\n') || 'no threads';
}

function countPosts(trial: Trial, title: string): number {
	return trial.forum.threads
		.flatMap(({ messages }) => messages)
		.filter(({ components }) => components.includes(title)).length;
}

/**
 * The promises a match thread makes to its readers, checked after the
 * instance finishes. Each returns a reason when broken.
 */
function brokenPromises(scenario: Scenario, trial: Trial): Array<string> {
	const broken: Array<string> = [];
	const { outcome } = trial.run;
	if ('error' in outcome) return [`the instance errored: ${outcome.error.message}`];
	if (outcome.output.status !== scenario.outcome)
		broken.push(`ended as ${outcome.output.status}, not ${scenario.outcome}`);

	const { threads } = trial.forum;
	if (threads.length !== 1) broken.push(`${threads.length} threads, not 1`);

	const pings = threads.flatMap(({ messages }) => messages).filter((m) => m.pingsHere);
	const expectedPings = scenario.liveAt === null ? 0 : 1;
	if (pings.length !== expectedPings)
		broken.push(`${pings.length} @here pings, not ${expectedPings}`);
	const [ping] = pings;
	if (
		ping &&
		scenario.liveAt !== null &&
		ping.postedAt - scenario.liveAt > MAX_PING_LATENCY_MS
	)
		broken.push(
			`@here ping at ${formatOffset(ping.postedAt)}, ${(ping.postedAt - scenario.liveAt) / MINUTE}m after the match went live`,
		);

	for (const map of scenario.finishedMaps) {
		const posts = countPosts(trial, `Map ${map} Complete`);
		if (posts !== 1) broken.push(`${posts} "Map ${map} Complete" posts, not 1`);
	}
	const result =
		scenario.outcome === 'forfeited' ? 'Match Forfeited' : 'Match Complete';
	const results = countPosts(trial, result);
	if (results !== 1) broken.push(`${results} "${result}" posts, not 1`);

	const terminalTag =
		scenario.outcome === 'forfeited' ? TAGS.Forfeited : TAGS.Completed;
	for (const thread of threads) {
		if (!thread.archived || !thread.tags.includes(terminalTag))
			broken.push(
				`thread ${thread.id} not archived with the ${scenario.outcome} tag`,
			);
	}

	const busiest = Math.max(
		...trial.fetches.map(
			(at) =>
				trial.fetches.filter((other) => other >= at && other < at + MINUTE)
					.length,
		),
	);
	if (busiest > MAX_FETCHES_PER_MINUTE)
		broken.push(`${busiest} VLR.gg page loads within one minute`);

	return broken;
}

type FaultKind = 'discord-write' | 'discord-write-applied' | 'eviction' | 'none';

/**
 * Promises the current code breaks, each with the fault that breaks it. The
 * model ignores these so it still catches everything else, and fails once one
 * stops reproducing, so a fix must delete its entry.
 */
const KNOWN_FINDINGS: Array<{ fault: FaultKind; reason: RegExp; scenario?: string }> = [
	// `discordRequest` returns null on a failed write, so the hook step caches
	// a lost post as a success and never retries it.
	{ fault: 'discord-write', reason: /^0 (@here pings|threads|".+" posts), not 1$/ },
	// A thread creation that lands but answers 503 looks like no thread, so the
	// workflow opens a second one and leaves the first unarchived.
	{
		fault: 'discord-write-applied',
		reason: /^(2 threads, not 1|thread \d+ not archived with the \w+ tag)$/,
	},
	// `handleUpcomingMatch` skips the sleep while the start is under 30 minutes
	// past, so the poll loop reloads the page back to back until the step budget.
	{
		fault: 'none',
		reason: /^the instance errored: Ran more than \d+ durable steps/,
		scenario: 'starts 40 minutes late',
	},
];

const reproduced = new Set<(typeof KNOWN_FINDINGS)[number]>();

// The counterexample for every promise broken that is not a known finding, or
// an empty string when the run kept them all.
function unexpectedBreaks(
	scenario: Scenario,
	trial: Trial,
	{ detail, fault }: { detail: string; fault: FaultKind },
): string {
	const broken = brokenPromises(scenario, trial).filter((reason) => {
		const known = KNOWN_FINDINGS.find(
			(finding) =>
				finding.fault === fault &&
				(finding.scenario ?? scenario.name) === scenario.name &&
				finding.reason.test(reason),
		);
		if (known) reproduced.add(known);
		return !known;
	});
	return broken.length === 0
		? ''
		: `Match that ${scenario.name}, ${detail}:\n${broken.join('\n')}\n\n${describeForum(trial)}`;
}

/**
 * Exhaustive single-fault exploration of `MatchTrackerWorkflow`: for each
 * scenario, every eviction point and every failed Discord write, one at a
 * time, against the real workflow code. See `.agents/skills/verify-valor-replay`.
 */
describe('MatchTrackerWorkflow under replay and faults', () => {
	const quiet = { debug: console.debug, error: console.error, warn: console.warn };

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		// Plain no-ops: a spy would keep every log line of thousands of replays.
		console.debug = console.error = console.warn = () => {};
	});

	afterEach(() => {
		vi.useRealTimers();
		Object.assign(console, quiet);
	});

	afterAll(() => {
		const stale = KNOWN_FINDINGS.filter((finding) => !reproduced.has(finding));
		if (stale.length > 0)
			throw new Error(
				`Known findings that no longer reproduce; delete them: ${stale.map(({ reason }) => String(reason)).join(', ')}`,
			);
	});

	describe.each(SCENARIOS)('a match that $name', (scenario) => {
		it('keeps its promises with no faults', async () => {
			const trial = await track(scenario, {
				evictAtBoundary: null,
				failDiscordWrite: null,
			});
			expect(
				unexpectedBreaks(scenario, trial, {
					detail: 'with no faults',
					fault: 'none',
				}),
			).toBe('');
		});

		it('keeps its promises when evicted at any step boundary', async () => {
			const clean = await track(scenario, {
				evictAtBoundary: null,
				failDiscordWrite: null,
			});
			// Faults are explored from a run that keeps its promises; a broken
			// clean run is reported by the no-fault test.
			if (brokenPromises(scenario, clean).length > 0) return;
			for (let boundary = 1; boundary <= clean.run.boundaries; boundary++) {
				const trial = await track(scenario, {
					evictAtBoundary: boundary,
					failDiscordWrite: null,
				});
				expect(
					unexpectedBreaks(scenario, trial, {
						detail: `evicted at boundary ${boundary}`,
						fault: 'eviction',
					}),
				).toBe('');
			}
		});

		it('keeps its promises when any one Discord write fails', async () => {
			const clean = await track(scenario, {
				evictAtBoundary: null,
				failDiscordWrite: null,
			});
			// Faults are explored from a run that keeps its promises; a broken
			// clean run is reported by the no-fault test.
			if (brokenPromises(scenario, clean).length > 0) return;
			for (let write = 1; write <= clean.forum.requests; write++) {
				const trial = await track(scenario, {
					evictAtBoundary: null,
					failDiscordWrite: { applied: false, write },
				});
				expect(
					unexpectedBreaks(scenario, trial, {
						detail: `Discord write ${write} failing once`,
						fault: 'discord-write',
					}),
				).toBe('');
			}
		});

		it('keeps its promises when any one Discord write lands but its response fails', async () => {
			const clean = await track(scenario, {
				evictAtBoundary: null,
				failDiscordWrite: null,
			});
			// Faults are explored from a run that keeps its promises; a broken
			// clean run is reported by the no-fault test.
			if (brokenPromises(scenario, clean).length > 0) return;
			for (let write = 1; write <= clean.forum.requests; write++) {
				const trial = await track(scenario, {
					evictAtBoundary: null,
					failDiscordWrite: { applied: true, write },
				});
				expect(
					unexpectedBreaks(scenario, trial, {
						detail: `Discord write ${write} landing, then answering 503`,
						fault: 'discord-write-applied',
					}),
				).toBe('');
			}
		});
	});
});
