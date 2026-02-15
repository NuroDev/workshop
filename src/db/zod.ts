import { createSchemaFactory } from 'drizzle-zod';
import { z } from 'zod';

import {
	events,
	matches,
	matchMaps,
	news,
	playerMatchMapStats,
	players,
	teams,
} from './schema';

const { createInsertSchema, createSelectSchema } = createSchemaFactory({
	zodInstance: z,
});

// ─── Select Schemas ──────────────────────────────────────────────────

export const SelectEventSchema = createSelectSchema(events, {
	dateEnd: (s) =>
		s.openapi({
			description: 'End date of the event',
			example: '2025-03-15',
		}),
	dateStart: (s) =>
		s.openapi({
			description: 'Start date of the event',
			example: '2025-03-01',
		}),
	id: (s) =>
		s.positive().openapi({
			description: 'VLR.gg event ID',
			example: 1234,
		}),
	logo: (s) =>
		s.url().openapi({
			description: 'URL to the event logo image',
		}),
	prize: (s) =>
		s.openapi({
			description: 'Prize pool',
			example: '$100,000',
		}),
	region: (s) =>
		s.openapi({
			description: 'Event region',
			example: 'North America',
		}),
	status: (s) =>
		s.openapi({
			description: 'Current event status',
		}),
	tier: (s) =>
		s.openapi({
			description: 'Event tier',
			example: 'S',
		}),
	title: (s) =>
		s.min(1).openapi({
			description: 'Event name',
			example: 'VCT Masters Tokyo',
		}),
	url: (s) =>
		s.min(1).openapi({
			description: 'VLR.gg event page path',
			example: '/event/1234/vct-masters-tokyo',
		}),
})
	.omit({
		createdAt: true,
		updatedAt: true,
	})
	.openapi('Event', {
		title: 'Event',
		description: 'A Valorant esports event',
	});

export const SelectMatchSchema = createSelectSchema(matches, {
	bestOf: (s) =>
		s.openapi({
			description: 'Best-of series format',
			example: 3,
		}),
	eventId: (s) =>
		s.openapi({
			description: 'ID of the parent event',
			example: 1234,
		}),
	id: (s) =>
		s.positive().int().openapi({
			description: 'VLR.gg match ID',
			example: 596408,
		}),
	patch: (s) =>
		s.openapi({
			description: 'Game patch version',
			example: '9.08',
		}),
	scheduledAt: (s) =>
		s.openapi({
			description: 'Scheduled match start time',
		}),
	scoreTeam1: (s) =>
		s.min(0).openapi({
			description: 'Maps won by team 1',
			example: 2,
		}),
	scoreTeam2: (s) =>
		s.min(0).openapi({
			description: 'Maps won by team 2',
			example: 1,
		}),
	status: (s) =>
		s.openapi({
			description: 'Current match status',
		}),
	team1Id: (s) =>
		s.openapi({
			description: 'VLR.gg team ID for team 1',
			example: 2593,
		}),
	team2Id: (s) =>
		s.openapi({
			description: 'VLR.gg team ID for team 2',
			example: 7386,
		}),
	url: (s) =>
		s.min(1).openapi({
			description: 'VLR.gg match page path',
			example: '/596408/team-a-vs-team-b',
		}),
})
	.omit({
		createdAt: true,
		updatedAt: true,
	})
	.openapi('Match', {
		title: 'Match',
		description: 'A Valorant esports match',
	});

export const SelectMatchMapSchema = createSelectSchema(matchMaps, {
	duration: (s) =>
		s.openapi({
			description: 'Map duration in seconds',
			example: 1935,
		}),
	id: (s) =>
		s.positive().openapi({
			description: 'Auto-incremented map record ID',
		}),
	mapName: (s) =>
		s.openapi({
			description: 'Name of the map played',
			example: 'Lotus',
		}),
	mapNumber: (s) =>
		s.positive().openapi({
			description: 'Map number in the series (1-indexed)',
			example: 1,
		}),
	matchId: (s) =>
		s.positive().openapi({
			description: 'Parent match ID',
		}),
	scoreTeam1: (s) =>
		s.openapi({
			description: 'Total rounds won by team 1',
			example: 13,
		}),
	scoreTeam1Atk: (s) =>
		s.openapi({
			description: 'Attack rounds won by team 1',
		}),
	scoreTeam1Def: (s) =>
		s.openapi({
			description: 'Defense rounds won by team 1',
		}),
	scoreTeam1Ot: (s) =>
		s.openapi({
			description: 'Overtime rounds won by team 1',
		}),
	scoreTeam2: (s) =>
		s.openapi({
			description: 'Total rounds won by team 2',
			example: 9,
		}),
	scoreTeam2Atk: (s) =>
		s.openapi({
			description: 'Attack rounds won by team 2',
		}),
	scoreTeam2Def: (s) =>
		s.openapi({
			description: 'Defense rounds won by team 2',
		}),
	scoreTeam2Ot: (s) =>
		s.openapi({
			description: 'Overtime rounds won by team 2',
		}),
})
	.omit({
		createdAt: true,
		updatedAt: true,
	})
	.openapi('Match Map', {
		title: 'Match Map',
		description: 'A Valorant esports match map',
	});

export const SelectNewsSchema = createSelectSchema(news, {
	id: (s) =>
		s.positive().openapi({
			description: 'VLR.gg news article ID',
			example: 5678,
		}),
	publishedAt: (s) =>
		s.openapi({
			description: 'Publication date',
			example: 'February 9, 2026',
		}),
	region: (s) =>
		s.openapi({
			description: 'News region',
			example: 'North America',
		}),
	title: (s) =>
		s.min(1).openapi({
			description: 'Article title',
			example: 'VCT Americas 2026 kicks off next week',
		}),
	url: (s) =>
		s.min(1).openapi({
			description: 'VLR.gg news article path',
			example: '/5678/vct-americas-2026-kicks-off',
		}),
})
	.omit({
		createdAt: true,
		updatedAt: true,
	})
	.openapi('News', {
		title: 'News',
		description: 'A VLR.gg news article',
	});

export const SelectPlayerSchema = createSelectSchema(players, {
	id: (s) =>
		s.positive().openapi({
			description: 'VLR.gg player ID',
			example: 2716,
		}),
	name: (s) =>
		s.min(1).openapi({
			description: 'Player in-game name',
			example: 'TenZ',
		}),
	realName: (s) =>
		s.openapi({
			description: 'Player real name',
			example: 'Tyson Ngo',
		}),
	teamId: (s) =>
		s.openapi({
			description: 'Current team ID',
		}),
	url: (s) =>
		s.openapi({
			description: 'VLR.gg player page path',
			example: '/player/2716/tenz',
		}),
})
	.omit({
		createdAt: true,
		updatedAt: true,
	})
	.openapi('Player', {
		title: 'Player',
		description: `A Valorant esports player`,
	});

export const SelectPlayerMatchMapStatsSchema = createSelectSchema(playerMatchMapStats, {
	acs: (s) =>
		s.openapi({
			description: 'Average Combat Score',
			example: 256.3,
		}),
	adr: (s) =>
		s.openapi({
			description: 'Average Damage per Round',
			example: 162.5,
		}),
	agent: (s) =>
		s.openapi({
			description: 'Agent played',
			example: 'Jett',
		}),
	assists: (s) =>
		s.openapi({
			description: 'Number of assists',
			example: 4,
		}),
	deaths: (s) =>
		s.openapi({
			description: 'Number of deaths',
			example: 12,
		}),
	firstDeaths: (s) =>
		s.openapi({
			description: 'First deaths',
			example: 3,
		}),
	firstKills: (s) =>
		s.openapi({
			description: 'First kills',
			example: 5,
		}),
	hsPercent: (s) =>
		s.openapi({
			description: 'Headshot percentage (0-100)',
			example: 28.5,
		}),
	id: (s) =>
		s.positive().openapi({
			description: 'Auto-incremented stat record ID',
		}),
	kast: (s) =>
		s.openapi({
			description: 'Kill/Assist/Survive/Trade percentage (0-100)',
			example: 75.0,
		}),
	kills: (s) =>
		s.openapi({
			description: 'Number of kills',
			example: 22,
		}),
	mapId: (s) =>
		s.positive().openapi({
			description: 'Parent match map ID',
		}),
	playerId: (s) =>
		s.positive().openapi({
			description: 'Player ID',
		}),
	plusMinus: (s) =>
		s.openapi({
			description: 'Kill/death differential',
			example: 10,
		}),
	teamId: (s) =>
		s.openapi({
			description: 'Team ID the player played for',
		}),
})
	.omit({
		createdAt: true,
		updatedAt: true,
	})
	.openapi('Player Match Map Stats', {
		title: 'Player Match Map Stats',
		description: "A Valorant esports player's statistics",
	});

export const SelectTeamSchema = createSelectSchema(teams, {
	id: (s) =>
		s.positive().openapi({
			description: 'VLR.gg team ID',
			example: 2593,
		}),
	logo: (s) =>
		s.url().openapi({
			description: 'URL to the team logo image',
		}),
	name: (s) =>
		s.min(1).openapi({
			description: 'Team name',
			example: 'Sentinels',
		}),
	region: (s) =>
		s.openapi({
			description: 'Team region',
			example: 'North America',
		}),
	url: (s) =>
		s.openapi({
			description: 'VLR.gg team page path',
			example: '/team/2593/sentinels',
		}),
})
	.omit({
		createdAt: true,
		updatedAt: true,
	})
	.openapi('Team', {
		title: 'Team',
		description: 'A Valorant esports team',
	});

// ─── Insert Schemas ──────────────────────────────────────────────────

export const InsertEventSchema = createInsertSchema(events, {
	id: (s) => s.positive(),
	logo: (s) => s.url(),
	status: (s) => s,
	title: (s) => s.min(1),
	url: (s) => s.min(1),
});

export const InsertMatchSchema = createInsertSchema(matches, {
	bestOf: (s) => s.positive(),
	eventId: (s) => s.positive(),
	id: (s) => s.positive(),
	scoreTeam1: (s) => s.min(0),
	scoreTeam2: (s) => s.min(0),
	team1Id: (s) => s.positive(),
	team2Id: (s) => s.positive(),
	url: (s) => s.min(1),
});

export const InsertMatchMapSchema = createInsertSchema(matchMaps, {
	mapNumber: (s) => s.positive(),
	matchId: (s) => s.positive(),
	scoreTeam1: (s) => s.min(0),
	scoreTeam1Atk: (s) => s.min(0),
	scoreTeam1Def: (s) => s.min(0),
	scoreTeam1Ot: (s) => s.min(0),
	scoreTeam2: (s) => s.min(0),
	scoreTeam2Atk: (s) => s.min(0),
	scoreTeam2Def: (s) => s.min(0),
	scoreTeam2Ot: (s) => s.min(0),
});

export const InsertNewsSchema = createInsertSchema(news, {
	id: (s) => s.positive(),
	title: (s) => s.min(1),
	url: (s) => s.min(1),
});

export const InsertPlayerSchema = createInsertSchema(players, {
	id: (s) => s.positive(),
	name: (s) => s.min(1),
	teamId: (s) => s.positive(),
});

export const InsertPlayerMatchMapStatsSchema = createInsertSchema(playerMatchMapStats, {
	acs: (s) => s.min(0),
	adr: (s) => s.min(0),
	assists: (s) => s.min(0),
	deaths: (s) => s.min(0),
	firstDeaths: (s) => s.min(0),
	firstKills: (s) => s.min(0),
	hsPercent: (s) => s.min(0).max(100),
	kast: (s) => s.min(0).max(100),
	kills: (s) => s.min(0),
	mapId: (s) => s.positive(),
	playerId: (s) => s.positive(),
	teamId: (s) => s.positive(),
});

export const InsertTeamSchema = createInsertSchema(teams, {
	id: (s) => s.positive(),
	logo: (s) => s.url(),
	name: (s) => s.min(1),
});
