import { z } from '@hono/zod-openapi';

export const EventsPageSchema = z
	.number()
	.int()
	.positive()
	.max(100)
	.default(1)
	.optional();

export const EventSchema = z.object({
	dates: z.string(),
	prize: z.string(),
	// TODO(@nurodev): Add enum for region
	region: z.string(),
	status: z.string(),
	thumbnailUrl: z.url(),
	title: z.string(),
	url: z.url(),
});

export const MatchTeamSchema = z.object({
	flag: z.string(),
	name: z.string(),
	score: z.string().optional(),
});

export const MatchSchema = z.object({
	eta: z.string().optional(),
	event: z.string(),
	series: z.string().optional(),
	status: z.string(),
	teams: z.tuple([MatchTeamSchema, MatchTeamSchema]),
	thumbnailUrl: z.string().optional(),
	time: z.string(),
	url: z.url(),
});

export const NewsSchema = z.object({
	author: z.string(),
	date: z.string(),
	description: z.string(),
	title: z.string(),
	url: z.url(),
});

export const RankingSchema = z.object({
	country: z.string(),
	logoUrl: z.url().optional(),
	rank: z.number(),
	rating: z.number(),
	team: z.string(),
	url: z.url(),
});

export const RankingsRegionEnum = z.enum([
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
]);

export const StatSchema = z.object({
	acs: z.number(),
	adr: z.number(),
	agents: z.array(z.string()),
	apr: z.number(),
	assists: z.number(),
	cl: z.number(),
	deaths: z.number(),
	fd: z.number(),
	fdpr: z.number(),
	fk: z.number(),
	fkpr: z.number(),
	hs: z.number(),
	kd: z.number(),
	kills: z.number(),
	kmax: z.number(),
	kpr: z.number(),
	org: z.string(),
	player: z.string(),
	rating: z.number(),
	rounds: z.number(),
	url: z.url(),
});

export const StatsRegionEnum = z.enum([
	RankingsRegionEnum.enum.ap,
	RankingsRegionEnum.enum.eu,
	RankingsRegionEnum.enum.jp,
	RankingsRegionEnum.enum.mn,
	RankingsRegionEnum.enum.na,
	RankingsRegionEnum.enum.oce,
	RankingsRegionEnum.enum.la,
]);

export const StatsTimespanSchema = z.enum(['30d', '60d', '90d', 'all']).default('30d');
