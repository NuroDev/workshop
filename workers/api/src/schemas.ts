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

export const StatsRegionEnum = z.enum([
	RankingsRegionEnum.enum.ap,
	RankingsRegionEnum.enum.eu,
	RankingsRegionEnum.enum.jp,
	RankingsRegionEnum.enum.mn,
	RankingsRegionEnum.enum.na,
	RankingsRegionEnum.enum.oce,
	RankingsRegionEnum.enum.la,
]);

export const StatsTimespanSchema = z.enum(['30', '60', '90', 'all']).default('30');
