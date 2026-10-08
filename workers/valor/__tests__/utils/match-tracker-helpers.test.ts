import type { ParsedMatch as Match } from '@vlr-gg/parser/types';
import type { WorkflowStep } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vite-plus/test';

import {
	getActiveRoundInfo,
	getMapSlots,
	getMapStatus,
	handleUpcomingMatch,
	isMatchStale,
	totalRoundsPlayed,
} from '#utils/match-tracker-helpers';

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

function makeMap(overrides: Partial<Match['maps'][number]> = {}): Match['maps'][number] {
	return {
		duration: null,
		mapNumber: 1,
		playerStats: [],
		rounds: [],
		team1Score: {},
		team2Score: {},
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

describe('getMapSlots', () => {
	it.each([3, 5])(
		'fills bestOf %i with ordered unnamed placeholders and preserves observed maps',
		(bestOf) => {
			const first = makeMap({
				mapName: 'Ascent',
				team1Score: { total: 13 },
				team2Score: { total: 7 },
			});
			const third = makeMap({ mapName: 'Haven', mapNumber: 3 });
			const match = makeMatch({ bestOf, maps: [third, first] });
			const slots = getMapSlots(match);

			expect(slots.map((map) => map.mapNumber)).toEqual(
				Array.from({ length: bestOf }, (_, index) => index + 1),
			);
			expect(slots[0]).toBe(first);
			expect(slots[2]).toBe(third);
			for (const slot of slots.filter((map) => map !== first && map !== third)) {
				expect(slot).toEqual(makeMap({ mapNumber: slot.mapNumber }));
				expect(slot).not.toHaveProperty('mapName');
			}
			expect(match.maps).toEqual([third, first]);
		},
	);

	it('uses only ordered observed slots when the format is unknown', () => {
		const second = makeMap({ mapName: 'Bind', mapNumber: 2 });
		const fifth = makeMap({ mapNumber: 5 });

		expect(getMapSlots(makeMatch({ maps: [fifth, second] }))).toEqual([
			second,
			fifth,
		]);
		expect(getMapSlots(makeMatch())).toEqual([]);
	});
});

describe('getMapStatus', () => {
	it.each(['upcoming', 'live'] as const)(
		'does not treat a map panel, empty scores, or 0-0 as play in a %s match',
		(status) => {
			const match = makeMatch({
				bestOf: 3,
				maps: [
					makeMap({ mapName: 'Ascent' }),
					makeMap({
						mapNumber: 2,
						team1Score: { total: 0 },
						team2Score: { total: 0 },
					}),
				],
				status,
			});

			expect([1, 2, 3].map((mapNumber) => getMapStatus(match, mapNumber))).toEqual([
				'waiting',
				'waiting',
				'waiting',
			]);
		},
	);

	it.each([
		[13, 12, 'live'],
		[14, 13, 'live'],
		[15, 13, 'complete'],
		[12, 13, 'live'],
		[13, 14, 'live'],
		[13, 15, 'complete'],
	] as const)('classifies %i-%i as %s', (team1, team2, expected) => {
		const match = makeMatch({
			maps: [
				makeMap({
					team1Score: { total: team1 },
					team2Score: { total: team2 },
				}),
			],
		});

		expect(getMapStatus(match, 1)).toBe(expected);
	});

	it.each(['score', 'rounds'] as const)(
		'keeps the highest played map live and completes earlier maps when later %s progress',
		(evidence) => {
			const later = makeMap({
				mapNumber: 2,
				...(evidence === 'score'
					? { team1Score: { total: 1 } }
					: {
							rounds: [
								{
									method: null,
									roundNumber: 1,
									score: null,
									side: 'attack',
									winner: 'team1',
								},
							],
						}),
			});
			const earlier = makeMap({
				team1Score: { total: 8 },
				team2Score: { total: 6 },
			});
			const unplayed = makeMap({ mapName: 'Haven', mapNumber: 3 });

			expect(getMapStatus(makeMatch({ maps: [unplayed, earlier] }), 1)).toBe(
				'live',
			);
			const match = makeMatch({ maps: [unplayed, later, earlier] });
			expect(getMapStatus(match, 1)).toBe('complete');
			expect(getMapStatus(match, 2)).toBe('live');
			expect(getMapStatus(match, 3)).toBe('waiting');
		},
	);

	it.each(['completed', 'forfeited', 'cancelled'] as const)(
		'marks unplayed maps not-played in a %s match',
		(status) => {
			const match = makeMatch({
				bestOf: 3,
				maps: [
					makeMap({ mapName: 'Ascent' }),
					makeMap({
						mapNumber: 2,
						team1Score: { total: 0 },
						team2Score: { total: 0 },
					}),
				],
				status,
			});

			expect([1, 2, 3].map((mapNumber) => getMapStatus(match, mapNumber))).toEqual([
				'not-played',
				'not-played',
				'not-played',
			]);
		},
	);

	it.each([
		['completed', 'complete'],
		['forfeited', 'interrupted'],
		['cancelled', 'interrupted'],
	] as const)('marks a partial played map in a %s match %s', (status, expected) => {
		const match = makeMatch({
			maps: [
				makeMap({
					team1Score: { total: 8 },
					team2Score: { total: 6 },
				}),
			],
			status,
		});

		expect(getMapStatus(match, 1)).toBe(expected);
	});

	it.each(['forfeited', 'cancelled'] as const)(
		'keeps a score-won map complete in a %s match',
		(status) => {
			const match = makeMatch({
				maps: [
					makeMap({
						team1Score: { total: 15 },
						team2Score: { total: 13 },
					}),
				],
				status,
			});

			expect(getMapStatus(match, 1)).toBe('complete');
		},
	);
});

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
