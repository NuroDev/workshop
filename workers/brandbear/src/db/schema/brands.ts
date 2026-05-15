import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const brands = sqliteTable(
	'brands',
	{
		description: text('description'),
		domain: text('domain').primaryKey(),
		extractionVersion: integer('extraction_version').notNull().default(1),
		firstSeenAt: integer('first_seen_at', {
			mode: 'timestamp',
		}).notNull(),
		lastRefreshedAt: integer('last_refreshed_at', {
			mode: 'timestamp',
		}).notNull(),
		name: text('name'),
		paletteJson: text('palette_json'),
		primaryColor: text('primary_color'),
		quality: text('quality', {
			enum: ['high', 'low', 'medium'],
		}).notNull(),
		themeColor: text('theme_color'),
	},
	(table) => [index('brands_last_refreshed_idx').on(table.lastRefreshedAt)],
);
