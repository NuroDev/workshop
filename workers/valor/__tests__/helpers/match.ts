import type { Match, MatchMap, PlayerStats } from '@nurodev/vlr-gg/parser';

/**
 * Builds a live match of the VCT that shows nothing optional.
 */
export function buildMatch(overrides: Partial<Match> = {}): Match {
	return {
		bestOf: null,
		event: {
			id: 1,
			logo: null,
			name: 'VCT 2027: Pacific Kickoff',
			series: null,
		},
		id: 1,
		maps: [],
		patch: null,
		scheduledAt: null,
		status: 'live',
		streams: [],
		team1: {
			id: 1,
			logo: null,
			name: 'Gen.G',
			score: null,
			tag: null,
			url: null,
		},
		team2: {
			id: 2,
			logo: null,
			name: 'T1',
			score: null,
			tag: null,
			url: null,
		},
		url: 'https://www.vlr.gg/1',
		vetoes: [],
		...overrides,
	};
}

/**
 * Builds a map with a score.
 */
export function buildMap(
	number: number,
	[team1, team2]: [team1: number | null, team2: number | null],
	overrides: Partial<MatchMap> = {},
): MatchMap {
	return {
		duration: null,
		name: null,
		number,
		players: [],
		rounds: [],
		team1Score: {
			attack: null,
			defense: null,
			overtime: null,
			total: team1,
		},
		team2Score: {
			attack: null,
			defense: null,
			overtime: null,
			total: team2,
		},
		...overrides,
	};
}

/**
 * Builds the stats of a player.
 */
export function buildPlayer(overrides: Partial<PlayerStats>): PlayerStats {
	return {
		acs: null,
		adr: null,
		agent: null,
		assists: null,
		deaths: null,
		firstDeaths: null,
		firstKills: null,
		headshotPercent: null,
		id: 1,
		kast: null,
		kills: null,
		name: 'Player',
		team: 'team1',
		url: 'https://www.vlr.gg/player/1/player',
		...overrides,
	};
}
