import { z } from '@hono/zod-openapi';

export const EventsPageSchema = z.coerce
	.number()
	.int()
	.positive()
	.max(100)
	.default(1)
	.optional()
	.openapi('', {
		title: 'Page',
		description: 'Page number for pagination',
	});

export const EventSchema = z
	.object({
		dates: z.string(),
		prize: z.string(),
		// TODO(@nurodev): Add enum for region
		region: z.string(),
		status: z.string(),
		thumbnailUrl: z.url(),
		title: z.string(),
		url: z.url(),
	})
	.openapi('Event', {
		title: 'Event',
		description: 'An esports event',
	});

export const MatchTeamSchema = z
	.object({
		flag: z.string(),
		name: z.string(),
		score: z.string().optional(),
	})
	.openapi('Team', {
		title: 'Team',
		description: 'A team participating in a match',
	});

export const MatchSchema = z
	.object({
		eta: z.string().optional(),
		event: z.string(),
		series: z.string().optional(),
		status: z.string(),
		teams: z.tuple([MatchTeamSchema, MatchTeamSchema]),
		thumbnailUrl: z.string().optional(),
		time: z.string(),
		url: z.url(),
	})
	.openapi('Match', {
		title: 'Match',
		description: 'An esports match',
	});

export const LiveMatchSchema = z
	.object({
		team1: z.string(),
		team2: z.string(),
		flag1: z.string(),
		flag2: z.string(),
		score1: z.string(),
		score2: z.string(),
		time_until_match: z.string(),
		match_event: z.string(),
		match_series: z.string(),
		match_page: z.url(),
	})
	.openapi('LiveMatch', {
		title: 'Live Match',
		description: 'A live match with current scores',
	});

export const NewsSchema = z
	.object({
		author: z.string(),
		date: z.string(),
		description: z.string(),
		title: z.string(),
		url: z.url(),
	})
	.openapi('News', {
		title: 'News',
		description: 'A news article',
	});

export const RankingSchema = z
	.object({
		country: z.string(),
		logoUrl: z.url().optional(),
		rank: z.number(),
		rating: z.number(),
		team: z.string(),
		url: z.url(),
	})
	.openapi('Ranking', {
		title: 'Ranking',
		description: 'A team ranking in a specific region',
	});

export const RankingsRegionEnum = z
	.enum([
		'ap', // asia-pacific
		'br', // Brazil
		'cn', // china
		'col', // collegiate
		'eu', // europe
		'gc', // game-changers
		'jp', // japan
		'kr', // korea
		'la-n', // la-n
		'la-s', // la-s
		'la', // latin-america
		'mn', // mena
		'na', // north-america
		'oce', // oceania
	])
	.openapi('Region', {
		title: 'Region',
		description: 'The shortname of the region to get rankings for',
	});

export const StatSchema = z
	.object({
		agents: z.array(z.string()),
		assists: z.number(),
		assistsPerRound: z.number(),
		averageCombatScore: z.number(),
		averageDamagePerRound: z.number(),
		clutchSuccessPercentage: z.number(),
		deaths: z.number(),
		firstDeaths: z.number(),
		firstDeathsPerRound: z.number(),
		firstKills: z.number(),
		firstKillsPerRound: z.number(),
		headshotPercentage: z.number(),
		killDeathRatio: z.number(),
		kills: z.number(),
		killsPerRound: z.number(),
		maxKills: z.number(),
		org: z.string().nullable(),
		player: z.string(),
		rating: z.number(),
		rounds: z.number(),
		url: z.url(),
	})
	.openapi('Player', {
		title: 'Player',
		description: 'A player statistic for a given timespan and region',
	});

export const StatsRegionEnum = z
	.enum([
		RankingsRegionEnum.enum.ap,
		RankingsRegionEnum.enum.eu,
		RankingsRegionEnum.enum.jp,
		RankingsRegionEnum.enum.mn,
		RankingsRegionEnum.enum.na,
		RankingsRegionEnum.enum.oce,
		RankingsRegionEnum.enum.la,
	])
	.openapi('Region', {
		title: 'Region',
		description: 'The shortname of the region to get statistics for',
	});

export const StatsTimespanSchema = z
	.enum(['30d', '60d', '90d', 'all'])
	.default('30d')
	.openapi('', {
		title: 'Timespan',
		description:
			'The timespan to retrieve statistics for (in days, or "all" for all time)',
	});
