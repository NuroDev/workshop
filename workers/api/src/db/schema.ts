import { relations } from 'drizzle-orm';
import { integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

// ─── Events ──────────────────────────────────────────────────────────

export const events = sqliteTable('events', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	dateEnd: text('date_end'),
	dateStart: text('date_start'),
	id: integer('id').primaryKey(),
	logo: text('logo'),
	prize: text('prize'),
	region: text('region'),
	status: text('status', {
		enum: ['upcoming', 'ongoing', 'completed'],
	}),
	tier: text('tier'),
	title: text('title').notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	url: text('url').notNull(),
});

export const eventsRelations = relations(events, ({ many }) => ({
	matches: many(matches),
}));

// ─── Teams ───────────────────────────────────────────────────────────

export const teams = sqliteTable('teams', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	id: integer('id').primaryKey(),
	logo: text('logo'),
	name: text('name').notNull(),
	region: text('region'),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	url: text('url'),
});

export const teamsRelations = relations(teams, ({ many }) => ({
	matchesAsTeam1: many(matches, { relationName: 'team1' }),
	matchesAsTeam2: many(matches, { relationName: 'team2' }),
	players: many(players),
}));

// ─── Players ─────────────────────────────────────────────────────────

export const players = sqliteTable('players', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	id: integer('id').primaryKey(),
	name: text('name').notNull(),
	realName: text('real_name'),
	teamId: integer('team_id').references(() => teams.id),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	url: text('url'),
});

export const playersRelations = relations(players, ({ many, one }) => ({
	stats: many(playerMatchMapStats),
	team: one(teams, {
		fields: [players.teamId],
		references: [teams.id],
	}),
}));

// ─── Matches ─────────────────────────────────────────────────────────

export const matches = sqliteTable('matches', {
	bestOf: integer('best_of'),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	eventId: integer('event_id').references(() => events.id),
	id: integer('id').primaryKey(),
	patch: text('patch'),
	scheduledAt: text('scheduled_at'),
	scoreTeam1: integer('score_team1'),
	scoreTeam2: integer('score_team2'),
	status: text('status', {
		enum: ['upcoming', 'live', 'completed'],
	}),
	team1Id: integer('team1_id').references(() => teams.id),
	team2Id: integer('team2_id').references(() => teams.id),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	url: text('url').notNull(),
});

export const matchesRelations = relations(matches, ({ many, one }) => ({
	event: one(events, {
		fields: [matches.eventId],
		references: [events.id],
	}),
	maps: many(matchMaps),
	team1: one(teams, {
		fields: [matches.team1Id],
		references: [teams.id],
		relationName: 'team1',
	}),
	team2: one(teams, {
		fields: [matches.team2Id],
		references: [teams.id],
		relationName: 'team2',
	}),
}));

// ─── Match Maps ──────────────────────────────────────────────────────

export const matchMaps = sqliteTable(
	'match_maps',
	{
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		duration: text('duration'),
		id: integer('id').primaryKey({ autoIncrement: true }),
		mapName: text('map_name'),
		mapNumber: integer('map_number').notNull(),
		matchId: integer('match_id')
			.notNull()
			.references(() => matches.id),
		scoreTeam1: integer('score_team1'),
		scoreTeam1Atk: integer('score_team1_atk'),
		scoreTeam1Def: integer('score_team1_def'),
		scoreTeam1Ot: integer('score_team1_ot'),
		scoreTeam2: integer('score_team2'),
		scoreTeam2Atk: integer('score_team2_atk'),
		scoreTeam2Def: integer('score_team2_def'),
		scoreTeam2Ot: integer('score_team2_ot'),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
	},
	(table) => [
		uniqueIndex('match_maps_match_map_unique').on(table.matchId, table.mapNumber),
	],
);

export const matchMapsRelations = relations(matchMaps, ({ many, one }) => ({
	match: one(matches, {
		fields: [matchMaps.matchId],
		references: [matches.id],
	}),
	playerStats: many(playerMatchMapStats),
}));

// ─── Player Match Map Stats ─────────────────────────────────────────

export const playerMatchMapStats = sqliteTable(
	'player_match_map_stats',
	{
		acs: real('acs'),
		adr: real('adr'),
		agent: text('agent'),
		assists: integer('assists'),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		deaths: integer('deaths'),
		firstDeaths: integer('first_deaths'),
		firstKills: integer('first_kills'),
		hsPercent: real('hs_percent'),
		id: integer('id').primaryKey({ autoIncrement: true }),
		kast: real('kast'),
		kills: integer('kills'),
		mapId: integer('map_id')
			.notNull()
			.references(() => matchMaps.id),
		playerId: integer('player_id')
			.notNull()
			.references(() => players.id),
		plusMinus: integer('plus_minus'),
		teamId: integer('team_id').references(() => teams.id),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
	},
	(table) => [uniqueIndex('player_map_stats_unique').on(table.mapId, table.playerId)],
);

export const playerMatchMapStatsRelations = relations(playerMatchMapStats, ({ one }) => ({
	map: one(matchMaps, {
		fields: [playerMatchMapStats.mapId],
		references: [matchMaps.id],
	}),
	player: one(players, {
		fields: [playerMatchMapStats.playerId],
		references: [players.id],
	}),
	team: one(teams, {
		fields: [playerMatchMapStats.teamId],
		references: [teams.id],
	}),
}));

// ─── Articles ────────────────────────────────────────────────────────

export const articles = sqliteTable('articles', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	id: integer('id').primaryKey(),
	publishedAt: text('published_at'),
	region: text('region'),
	title: text('title').notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	url: text('url').notNull(),
});
