import { createSchemaFactory } from 'drizzle-zod';
import { z } from 'zod';

import {
	events,
	matches,
	matchMapScores,
	matchMaps,
	matchTeams,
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
			description: 'End date of the event (YYYY-MM-DD)',
			example: '2025-03-15',
		}),
	dateStart: (s) =>
		s.openapi({
			description: 'Start date of the event (YYYY-MM-DD)',
			example: '2025-03-01',
		}),
	id: (s) =>
		s.positive().openapi({
			description: 'VLR.gg event ID',
			example: 2097,
		}),
	logo: (s) =>
		s.url().openapi({
			description: 'URL to the event logo image',
			example: 'https://owcdn.net/img/63067806d167d.png',
		}),
	prize: (s) =>
		s.openapi({
			description: 'Prize pool amount',
			example: '$1,000,000',
		}),
	region: (s) =>
		s.openapi({
			description: 'Geographic region of the event',
			example: 'International',
		}),
	status: (s) =>
		s.openapi({
			description: 'Current event status: upcoming, ongoing, or completed',
			example: 'completed',
		}),
	tier: (s) =>
		s.openapi({
			description: 'Event tier (S, A, B, C, D)',
			example: 'S',
		}),
	title: (s) =>
		s.min(1).openapi({
			description: 'Event name',
			example: 'Champions Tour 2025: Masters Bangkok',
		}),
	url: (s) =>
		s.min(1).openapi({
			description: 'VLR.gg event page path',
			example: '/event/2097/champions-tour-2025-masters-bangkok',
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
			description: 'Best-of series format (1, 3, or 5)',
			example: 3,
		}),
	eventId: (s) =>
		s.openapi({
			description: 'VLR.gg event ID of the parent event',
			example: 2097,
		}),
	id: (s) =>
		s.positive().int().openapi({
			description: 'VLR.gg match ID',
			example: 596408,
		}),
	patch: (s) =>
		s.openapi({
			description: 'Valorant game patch version',
			example: '12.00',
		}),
	scheduledAt: (s) =>
		s.openapi({
			description: 'Scheduled match start time (ISO 8601 datetime)',
			example: '2025-03-01T18:00:00Z',
		}),
	status: (s) =>
		s.openapi({
			description: 'Current match status: upcoming, live, or completed',
			example: 'completed',
		}),
	url: (s) =>
		s.min(1).openapi({
			description: 'VLR.gg match page URL',
			example: 'https://www.vlr.gg/596408/mibr-vs-furia',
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

export const SelectMatchTeamSchema = createSelectSchema(matchTeams, {
	id: (s) =>
		s.positive().openapi({
			description: 'Auto-incremented match team record ID',
			example: 1,
		}),
	matchId: (s) =>
		s.positive().openapi({
			description: 'VLR.gg match ID',
			example: 596408,
		}),
	position: (s) =>
		s.openapi({
			description: 'Team position in the match (1 or 2)',
			example: 1,
		}),
	score: (s) =>
		s.openapi({
			description: 'Number of maps won by this team',
			example: 2,
		}),
	teamId: (s) =>
		s.positive().openapi({
			description: 'VLR.gg team ID',
			example: 2593,
		}),
})
	.omit({
		createdAt: true,
		updatedAt: true,
	})
	.openapi('MatchTeam', {
		title: 'Match Team',
		description: 'A team participating in a match',
	});

export const SelectMatchMapSchema = createSelectSchema(matchMaps, {
	duration: (s) =>
		s.openapi({
			description: 'Map duration in seconds',
			example: 2340,
		}),
	id: (s) =>
		s.positive().openapi({
			description: 'Auto-incremented map record ID',
			example: 1,
		}),
	mapName: (s) =>
		s.openapi({
			description:
				'Name of the Valorant map played (e.g. Abyss, Ascent, Bind, Breeze, Fracture, Haven, Icebox, Lotus, Pearl, Split, Sunset)',
			example: 'Lotus',
		}),
	mapNumber: (s) =>
		s.positive().openapi({
			description: 'Map number in the series (1-indexed)',
			example: 1,
		}),
	matchId: (s) =>
		s.positive().openapi({
			description: 'VLR.gg match ID of the parent match',
			example: 596408,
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

export const SelectMatchMapScoreSchema = createSelectSchema(matchMapScores, {
	attack: (s) =>
		s.openapi({
			description: 'Rounds won on attack side',
			example: 7,
		}),
	defense: (s) =>
		s.openapi({
			description: 'Rounds won on defense side',
			example: 6,
		}),
	id: (s) =>
		s.positive().openapi({
			description: 'Auto-incremented map score record ID',
			example: 1,
		}),
	mapId: (s) =>
		s.positive().openapi({
			description: 'ID of the parent match map record',
			example: 1,
		}),
	overtime: (s) =>
		s.openapi({
			description: 'Overtime rounds won',
			example: 0,
		}),
	position: (s) =>
		s.openapi({
			description: 'Team position (1 or 2)',
			example: 1,
		}),
	total: (s) =>
		s.openapi({
			description: 'Total rounds won',
			example: 13,
		}),
})
	.omit({
		createdAt: true,
		updatedAt: true,
	})
	.openapi('Match Map Score', {
		title: 'Match Map Score',
		description: 'Round scores for a team on a single map',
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
			description: "VLR.gg team ID of the player's current team",
			example: 2593,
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
			description: 'Average Combat Score per round',
			example: 256.3,
		}),
	adr: (s) =>
		s.openapi({
			description: 'Average Damage per Round',
			example: 162.5,
		}),
	agent: (s) =>
		s.openapi({
			description: 'Valorant agent played this map',
			example: 'Jett',
		}),
	assists: (s) =>
		s.openapi({
			description: 'Total assists',
			example: 4,
		}),
	deaths: (s) =>
		s.openapi({
			description: 'Total deaths',
			example: 12,
		}),
	firstDeaths: (s) =>
		s.openapi({
			description: 'Number of rounds where this player died first',
			example: 3,
		}),
	firstKills: (s) =>
		s.openapi({
			description: 'Number of rounds where this player got the first kill',
			example: 5,
		}),
	hsPercent: (s) =>
		s.openapi({
			description: 'Headshot percentage (0.0-100.0)',
			example: 28.5,
		}),
	id: (s) =>
		s.positive().openapi({
			description: 'Auto-incremented stat record ID',
			example: 1,
		}),
	kast: (s) =>
		s.openapi({
			description:
				'Percentage of rounds with a Kill, Assist, Survived, or Traded (0.0-100.0)',
			example: 75.0,
		}),
	kills: (s) =>
		s.openapi({
			description: 'Total kills',
			example: 22,
		}),
	mapId: (s) =>
		s.positive().openapi({
			description: 'ID of the parent match map record',
			example: 1,
		}),
	playerId: (s) =>
		s.positive().openapi({
			description: 'VLR.gg player ID',
			example: 2716,
		}),
	plusMinus: (s) =>
		s.openapi({
			description: 'Kill/death differential (kills minus deaths)',
			example: 10,
		}),
	teamId: (s) =>
		s.openapi({
			description: 'VLR.gg team ID of the team the player played for',
			example: 2593,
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
			example: 'https://owcdn.net/img/62a40cc2b5e29.png',
		}),
	name: (s) =>
		s.min(1).openapi({
			description: 'Team name',
			example: 'Sentinels',
		}),
	region: (s) =>
		s.openapi({
			description: 'Geographic region of the team',
			example: 'North America',
		}),
	url: (s) =>
		s.openapi({
			description: 'VLR.gg team page path',
			example: '/team/2593/fnatic',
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

// ─── Composite Schemas (Enriched Responses) ─────────────────────────

const MatchTeamInfoSchema = SelectTeamSchema.pick({
	id: true,
	logo: true,
	name: true,
}).openapi('MatchTeamInfo', {
	description: 'Inline team summary for match responses',
	title: 'Match Team Info',
});

const MatchTeamWithScoreSchema = MatchTeamInfoSchema.extend({
	score: z.number().min(0).nullable().openapi({
		description: 'Number of maps won by this team',
		example: 2,
	}),
}).openapi('MatchTeamWithScore', {
	description: 'Team summary with series score',
	title: 'Match Team With Score',
});

const MapTeamScoreSchema = z
	.object({
		attack: z.number().nullable().openapi({
			description: 'Rounds won on attack side',
			example: 7,
		}),
		defense: z.number().nullable().openapi({
			description: 'Rounds won on defense side',
			example: 6,
		}),
		overTime: z.number().nullable().openapi({
			description: 'Overtime rounds won',
			example: 0,
		}),
		value: z.number().nullable().openapi({
			description: 'Total rounds won',
			example: 13,
		}),
	})
	.openapi('MapTeamScore', {
		description: 'Round scores for a team on a single map',
		title: 'Map Team Score',
	});

const MatchEventSchema = SelectEventSchema.pick({
	id: true,
	logo: true,
	title: true,
}).openapi('MatchEvent', {
	description: 'Inline event summary for match responses',
	title: 'Match Event',
});

export const MatchListItemSchema = SelectMatchSchema.omit({
	eventId: true,
})
	.extend({
		event: MatchEventSchema.nullable(),
		teams: z.tuple([
			MatchTeamWithScoreSchema.nullable(),
			MatchTeamWithScoreSchema.nullable(),
		]),
	})
	.openapi('MatchListItem', {
		description: 'A match with inline team and event details',
		title: 'Match List Item',
	});

export const MatchDetailPlayerStatSchema = SelectPlayerMatchMapStatsSchema.omit({
	mapId: true,
	playerId: true,
})
	.extend({
		player: SelectPlayerSchema.pick({
			id: true,
			name: true,
		}),
	})
	.openapi('MatchDetailPlayerStat', {
		description: 'Player statistics for a single map with inline player info',
		title: 'Match Detail Player Stat',
	});

export const MatchDetailMapSchema = SelectMatchMapSchema.omit({
	mapName: true,
	mapNumber: true,
	matchId: true,
})
	.extend({
		name: z.string().nullable().openapi({
			description:
				'Name of the Valorant map played (e.g. Abyss, Ascent, Bind, Breeze, Fracture, Haven, Icebox, Lotus, Pearl, Split, Sunset)',
			example: 'Lotus',
		}),
		order: z.number().positive().openapi({
			description: 'Map number in the series (1-indexed)',
			example: 1,
		}),
		playerStats: z.array(MatchDetailPlayerStatSchema),
		teamScores: z.tuple([MapTeamScoreSchema, MapTeamScoreSchema]),
	})
	.openapi('MatchDetailMap', {
		description: 'A map result with per-player stats',
		title: 'Match Detail Map',
	});

export const MatchDetailSchema = MatchListItemSchema.omit({})
	.extend({
		maps: z.array(MatchDetailMapSchema),
	})
	.openapi('MatchDetail', {
		description: 'Full match detail with maps and player stats',
		title: 'Match Detail',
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
	url: (s) => s.min(1),
});

export const InsertMatchTeamSchema = createInsertSchema(matchTeams, {
	matchId: (s) => s.positive(),
	score: (s) => s.min(0),
	teamId: (s) => s.positive(),
});

export const InsertMatchMapSchema = createInsertSchema(matchMaps, {
	mapNumber: (s) => s.positive(),
	matchId: (s) => s.positive(),
});

export const InsertMatchMapScoreSchema = createInsertSchema(matchMapScores, {
	mapId: (s) => s.positive(),
	total: (s) => s.min(0),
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
