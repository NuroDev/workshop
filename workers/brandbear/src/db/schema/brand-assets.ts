import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { brands } from './brands';

export const brandAssets = sqliteTable(
	'brand_assets',
	{
		brandDomain: text('brand_domain')
			.notNull()
			.references(() => brands.domain, {
				onDelete: 'cascade',
			}),
		createdAt: integer('created_at', {
			mode: 'timestamp',
		}).notNull(),
		format: text('format', {
			enum: ['ico', 'jpg', 'png', 'svg', 'webp'],
		}).notNull(),
		height: integer('height'),
		kind: text('kind', {
			enum: ['icon', 'logo', 'mark', 'symbol'],
		}).notNull(),
		r2Key: text('r2_key').notNull(),
		sourceUrl: text('source_url').notNull(),
		theme: text('theme', {
			enum: ['dark', 'light'],
		}),
		width: integer('width'),
	},
	(table) => [
		primaryKey({
			columns: [table.brandDomain, table.kind, table.r2Key],
		}),
		index('brand_assets_domain_idx').on(table.brandDomain),
	],
);
