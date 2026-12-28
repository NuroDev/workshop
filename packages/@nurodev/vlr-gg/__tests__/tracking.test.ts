import { describe, it } from 'vite-plus/test';

import { createTracking, trackFailure, trackMatch } from '#/lib/tracking.ts';
import type { Poll } from '#/lib/tracking.ts';
import { parseMatch } from '#/parser.ts';
import { buildMatchPage } from '#/tests/helpers/pages.ts';
import type { Match } from '#/types.ts';

const NOW = Date.parse('2027-01-11T10:00:00Z');
const MINUTE = 60_000;

function buildMatch(
	note: string,
	minutes: number | null,
	maps?: Array<[team1: number, team2: number] | null>,
): Match {
	const page = buildMatchPage({
		maps,
		note,
		time: minutes === null ? undefined : new Date(NOW + minutes * MINUTE),
	});
	return parseMatch(page, 1).unwrap();
}

function readNext({ next }: Poll): number | string {
	return next.type === 'wait' ? next.milliseconds / MINUTE : next.outcome;
}

function listHooks(matches: Array<Match>): Array<string> {
	let tracking = createTracking(NOW);
	return matches.flatMap((match) => {
		const poll = trackMatch(tracking, match, NOW);
		({ tracking } = poll);
		return poll.occurrences.map(({ hook }) => hook);
	});
}

function failPolls(count: number, retryAfter = 0): Array<number | string> {
	let tracking = createTracking(NOW);
	return Array.from(
		{
			length: count,
		},
		() => {
			const poll = trackFailure(
				tracking,
				{
					message: 'HTTP 503',
					retryAfterMs: retryAfter,
				},
				NOW,
			);
			({ tracking } = poll);
			return readNext(poll);
		},
	);
}

describe('the wait after a poll of an upcoming match', () => {
	it.for([
		{
			minutes: 20_000,
			wait: 720,
			why: 'half a day, because a match can move',
		},
		{
			minutes: 600,
			wait: 570,
			why: 'until half an hour before the match',
		},
		{
			minutes: 20,
			wait: 5,
			why: 'short, because a match can start early',
		},
		{
			minutes: 3,
			wait: 3,
			why: 'until the match, when that is sooner',
		},
		{
			minutes: 0,
			wait: 0.5,
			why: 'the interval of a live match when it is due',
		},
		{
			minutes: -40,
			wait: 5,
			why: 'longer when the match is delayed',
		},
		{
			minutes: null,
			wait: 30,
			why: 'long when the match has no time',
		},
		{
			minutes: -4_320,
			wait: 'unresolved',
			why: 'over after three days',
		},
	])('$minutes minutes ahead is $why', ({ minutes, wait }, { expect }) => {
		const poll = trackMatch(createTracking(NOW), buildMatch('-', minutes), NOW);
		expect(readNext(poll)).toBe(wait);
	});

	it('is never shorter than the interval of a live match', ({ expect }) => {
		const start = NOW + 30 * MINUTE;
		const waits = [start - 30 * MINUTE - 1, start - 1].map((now) =>
			readNext(trackMatch(createTracking(now), buildMatch('-', 30), now)),
		);
		expect(waits).toEqual([0.5, 0.5]);
	});
});

describe('the wait after a poll of a live match', () => {
	const { tracking: started } = trackMatch(
		createTracking(NOW),
		buildMatch('live', 0),
		NOW,
	);

	it.for([
		{
			minutes: -60,
			wait: 0.5,
			why: 'half a minute',
		},
		{
			minutes: null,
			wait: 0.5,
			why: 'half a minute without a time',
		},
		{
			minutes: -1_500,
			wait: 30,
			why: 'long when the match should be over',
		},
		{
			minutes: -4_320,
			wait: 'unresolved',
			why: 'over after three days',
		},
	])('due $minutes minutes ahead is $why', ({ minutes, wait }, { expect }) => {
		const poll = trackMatch(started, buildMatch('live', minutes), NOW);
		expect(readNext(poll)).toBe(wait);
	});
});

describe('a live match whose page says that it is upcoming', () => {
	it('is not reported as delayed, and does not start again', ({ expect }) => {
		const hooks = listHooks([
			buildMatch('live', -40),
			buildMatch('-', -40),
			buildMatch('live', -40),
		]);
		expect(hooks).toEqual(['onMatchStart']);
	});

	it.for([
		{
			minutes: -40,
			wait: 0.5,
			why: 'the interval of a live match',
		},
		{
			minutes: null,
			wait: 0.5,
			why: 'the interval of a live match without a time',
		},
		{
			minutes: 600,
			wait: 570,
			why: 'until half an hour before its new time, when it was postponed',
		},
		{
			minutes: -1_500,
			wait: 30,
			why: 'long when the match should be over',
		},
	])('due $minutes minutes ahead waits $why', ({ minutes, wait }, { expect }) => {
		const live = trackMatch(createTracking(NOW), buildMatch('live', 0), NOW);
		const poll = trackMatch(live.tracking, buildMatch('-', minutes), NOW);
		expect(readNext(poll)).toBe(wait);
	});
});

describe('the rounds of a live match', () => {
	it('are reported once when the page loses the score for a poll', ({ expect }) => {
		const hooks = listHooks([
			buildMatch('live', 0, [[3, 2]]),
			buildMatch('live', 0, [null]),
			buildMatch('live', 0, [[3, 2]]),
			buildMatch('live', 0, [[4, 2]]),
		]);
		expect(hooks).toEqual(['onMatchStart', 'onRoundComplete', 'onRoundComplete']);
	});
});

describe('the wait after a poll that failed', () => {
	it('grows to five minutes', ({ expect }) => {
		expect(failPolls(6)).toEqual([0.5, 1, 2, 4, 5, 5]);
	});

	it('is what the site asks for, up to half an hour', ({ expect }) => {
		expect(failPolls(1, 10 * MINUTE)).toEqual([10]);
		expect(failPolls(1, 600 * MINUTE)).toEqual([30]);
	});

	it('is short again after a poll that worked', ({ expect }) => {
		const failure = {
			message: 'HTTP 503',
			retryAfterMs: 0,
		};
		const failed = trackFailure(
			trackFailure(createTracking(NOW), failure, NOW).tracking,
			failure,
			NOW,
		);
		expect(failed.tracking).toMatchObject({
			consecutiveFailures: 2,
			lastFailure: 'HTTP 503',
		});

		const worked = trackMatch(failed.tracking, buildMatch('live', 0), NOW);
		expect(worked.tracking).toMatchObject({
			consecutiveFailures: 0,
			lastFailure: null,
		});
		expect(readNext(trackFailure(worked.tracking, failure, NOW))).toBe(0.5);
	});

	it('ends three days after the first poll when none worked', ({ expect }) => {
		const poll = trackFailure(
			createTracking(NOW - 4_320 * MINUTE),
			{
				message: 'HTTP 404',
				retryAfterMs: 0,
			},
			NOW,
		);
		expect(readNext(poll)).toBe('unresolved');
	});
});
