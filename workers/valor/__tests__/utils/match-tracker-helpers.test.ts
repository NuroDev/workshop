import type { ParsedMatch as Match } from '@vlr-gg/parser/types';
import type { WorkflowStep } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vite-plus/test';

import {
	getActiveRoundInfo,
	handleUpcomingMatch,
	isMatchStale,
	totalRoundsPlayed,
} from '#/utils/match-tracker-helpers.ts';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const THIRTY_MIN_MS = 30 * 60 * 1000;
const FIVE_MIN_MS = 5 * 60 * 1000;

function makeMatch(overrides: Partial<Match> = {}): Match {
	return {
		id: 1,
		maps: [],
		status: 'live',
		streams: [],
		team1: { id: 1, name: 'A' } as Match['team1'],
		team2: { id: 2, name: 'B' } as Match['team2'],
		url: '/1',
		vetoes: [],
		...overrides,
	};
}

function makeStep(): WorkflowStep & {
	do: ReturnType<typeof vi.fn>;
	sleep: ReturnType<typeof vi.fn>;
	sleepUntil: ReturnType<typeof vi.fn>;
} {
	return {
		do: vi
			.fn()
			.mockImplementation((_name: string, cb: () => unknown) =>
				Promise.resolve(cb()),
			),
		sleep: vi.fn().mockResolvedValue(undefined),
		sleepUntil: vi.fn().mockResolvedValue(undefined),
	} as unknown as WorkflowStep & {
		do: ReturnType<typeof vi.fn>;
		sleep: ReturnType<typeof vi.fn>;
		sleepUntil: ReturnType<typeof vi.fn>;
	};
}

describe('totalRoundsPlayed', () => {
	it('returns 0 for a match with no maps', () => {
		expect(totalRoundsPlayed(makeMatch())).toBe(0);
	});

	it('sums round totals across all maps', () => {
		const match = makeMatch({
			maps: [
				{
					duration: null,
					mapNumber: 1,
					playerStats: [],
					rounds: [],
					team1Score: { total: 13 },
					team2Score: { total: 7 },
				},
				{
					duration: null,
					mapNumber: 2,
					playerStats: [],
					rounds: [],
					team1Score: { total: 4 },
					team2Score: { total: 5 },
				},
			],
		});
		expect(totalRoundsPlayed(match)).toBe(29);
	});

	it('treats undefined map scores as 0', () => {
		const match = makeMatch({
			maps: [
				{
					duration: null,
					mapNumber: 1,
					playerStats: [],
					rounds: [],
					team1Score: { total: 8 },
					team2Score: {},
				},
				{
					duration: null,
					mapNumber: 2,
					playerStats: [],
					rounds: [],
					team1Score: {},
					team2Score: {},
				},
			],
		});
		expect(totalRoundsPlayed(match)).toBe(8);
	});
});

describe('getActiveRoundInfo', () => {
	it('returns null when no map has any rounds', () => {
		expect(getActiveRoundInfo(makeMatch())).toBeNull();
	});

	it('reports the in-progress map and round count', () => {
		const match = makeMatch({
			maps: [
				{
					duration: null,
					mapNumber: 1,
					playerStats: [],
					rounds: [],
					team1Score: { total: 13 },
					team2Score: { total: 7 },
				},
				{
					duration: null,
					mapNumber: 2,
					playerStats: [],
					rounds: [],
					team1Score: { total: 4 },
					team2Score: { total: 5 },
				},
			],
		});
		expect(getActiveRoundInfo(match)).toEqual({
			mapNumber: 2,
			roundNumber: 9,
			totalRounds: 29,
		});
	});

	it('treats a map with no rounds as not active', () => {
		const match = makeMatch({
			maps: [
				{
					duration: null,
					mapNumber: 1,
					playerStats: [],
					rounds: [],
					team1Score: { total: 8 },
					team2Score: { total: 3 },
				},
				{
					duration: null,
					mapNumber: 2,
					playerStats: [],
					rounds: [],
					team1Score: {},
					team2Score: {},
				},
			],
		});
		expect(getActiveRoundInfo(match)).toEqual({
			mapNumber: 1,
			roundNumber: 11,
			totalRounds: 11,
		});
	});
});

describe('isMatchStale', () => {
	it('returns false for upcoming matches', () => {
		const match = makeMatch({
			scheduledAt: new Date(Date.now() - 2 * ONE_DAY_MS).toISOString(),
			status: 'upcoming',
		});
		expect(isMatchStale(match, ONE_DAY_MS)).toBe(false);
	});

	it('returns false for completed matches', () => {
		const match = makeMatch({
			scheduledAt: new Date(Date.now() - 2 * ONE_DAY_MS).toISOString(),
			status: 'completed',
		});
		expect(isMatchStale(match, ONE_DAY_MS)).toBe(false);
	});

	it('returns false when a live match has no scheduledAt', () => {
		expect(isMatchStale(makeMatch({ status: 'live' }), ONE_DAY_MS)).toBe(false);
	});

	it('returns false for a live match scheduled within the threshold', () => {
		const match = makeMatch({
			scheduledAt: new Date(Date.now() - ONE_DAY_MS / 2).toISOString(),
		});
		expect(isMatchStale(match, ONE_DAY_MS)).toBe(false);
	});

	it('returns true for a live match scheduled outside the threshold', () => {
		const match = makeMatch({
			scheduledAt: new Date(Date.now() - 2 * ONE_DAY_MS).toISOString(),
		});
		expect(isMatchStale(match, ONE_DAY_MS)).toBe(true);
	});
});

describe('handleUpcomingMatch', () => {
	it('sleeps 5 minutes when no scheduled time is provided', async () => {
		const step = makeStep();
		await handleUpcomingMatch({
			maxUpcomingSleepMs: THIRTY_MIN_MS,
			recentlyPassedMs: THIRTY_MIN_MS,
			scheduledAt: undefined,
			step,
			stepName: 'init',
			tag: '[t]',
		});
		expect(step.do).toHaveBeenCalledWith('wait-decision-init', expect.any(Function));
		expect(step.sleep).toHaveBeenCalledWith('wait-init', FIVE_MIN_MS);
		expect(step.sleepUntil).not.toHaveBeenCalled();
	});

	it('caps sleepUntil at scheduledAt - maxUpcomingSleepMs for far-future starts', async () => {
		const step = makeStep();
		const scheduledMs = Date.now() + 3 * 60 * 60 * 1000;
		const future = new Date(scheduledMs).toISOString();
		await handleUpcomingMatch({
			maxUpcomingSleepMs: THIRTY_MIN_MS,
			recentlyPassedMs: THIRTY_MIN_MS,
			scheduledAt: future,
			step,
			stepName: '0',
			tag: '[t]',
		});
		expect(step.do).toHaveBeenCalledWith('wait-decision-0', expect.any(Function));
		expect(step.sleepUntil).toHaveBeenCalledWith(
			'wait-0',
			new Date(scheduledMs - THIRTY_MIN_MS),
		);
		expect(step.sleep).not.toHaveBeenCalled();
	});

	it('slow-polls inside the cap window to detect early starts', async () => {
		const step = makeStep();
		const future = new Date(Date.now() + 15 * 60 * 1000).toISOString();
		await handleUpcomingMatch({
			maxUpcomingSleepMs: THIRTY_MIN_MS,
			recentlyPassedMs: THIRTY_MIN_MS,
			scheduledAt: future,
			step,
			stepName: 'cap',
			tag: '[t]',
		});
		expect(step.do).toHaveBeenCalledWith('wait-decision-cap', expect.any(Function));
		expect(step.sleep).toHaveBeenCalledWith('wait-cap', FIVE_MIN_MS);
		expect(step.sleepUntil).not.toHaveBeenCalled();
	});

	it('skips sleep when scheduled time recently passed', async () => {
		const step = makeStep();
		const recent = new Date(Date.now() - 5 * 60 * 1000).toISOString();
		await handleUpcomingMatch({
			maxUpcomingSleepMs: THIRTY_MIN_MS,
			recentlyPassedMs: THIRTY_MIN_MS,
			scheduledAt: recent,
			step,
			stepName: '1',
			tag: '[t]',
		});
		expect(step.do).toHaveBeenCalledWith('wait-decision-1', expect.any(Function));
		expect(step.sleep).not.toHaveBeenCalled();
		expect(step.sleepUntil).not.toHaveBeenCalled();
	});

	it('sleeps 5 minutes when scheduled time is long past (delayed)', async () => {
		const step = makeStep();
		const past = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
		await handleUpcomingMatch({
			maxUpcomingSleepMs: THIRTY_MIN_MS,
			recentlyPassedMs: THIRTY_MIN_MS,
			scheduledAt: past,
			step,
			stepName: '2',
			tag: '[t]',
		});
		expect(step.do).toHaveBeenCalledWith('wait-decision-2', expect.any(Function));
		expect(step.sleep).toHaveBeenCalledWith('wait-2', FIVE_MIN_MS);
	});
});
