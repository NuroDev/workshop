import type { ParsedMatch as Match } from '@vlr-gg/parser/types';
import { describe, expect, it } from 'vite-plus/test';

import {
	getActiveRoundInfo,
	isMatchStale,
	totalRoundsPlayed,
} from '#/utils/match-tracker-helpers.ts';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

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
