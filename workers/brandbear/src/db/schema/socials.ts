import { primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { brands } from './brands';

export const socials = sqliteTable(
	'socials',
	{
		brandDomain: text('brand_domain')
			.notNull()
			.references(() => brands.domain, {
				onDelete: 'cascade',
			}),
		handle: text('handle'),
		kind: text('kind', {
			enum: [
				'bluesky',
				'discord',
				'facebook',
				'github',
				'instagram',
				'linkedin',
				'mastodon',
				'other',
				'tiktok',
				'twitter',
				'youtube',
			],
		}).notNull(),
		url: text('url').notNull(),
	},
	(table) => [
		primaryKey({
			columns: [table.brandDomain, table.kind],
		}),
	],
);
