import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { EventTierEnum } from '~/parsers/events';
import { EventStatusEnum } from '~/parsers/events/status';

export const events = sqliteTable('events', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	dateEnd: integer('date_end', { mode: 'timestamp' }),
	dateStart: integer('date_start', { mode: 'timestamp' }),
	id: integer('id').primaryKey(),
	logo: text('logo').notNull(),
	prize: real('prize'),
	regionName: text('region_name'),
	// TODO(@nurodev): Replace `length` with `enum` from `RegionCodeEnum`
	regionCode: text('region_code', { length: 2 }).notNull(),
	status: text('status', {
		enum: [
			EventStatusEnum.enum.upcoming,
			EventStatusEnum.enum.ongoing,
			EventStatusEnum.enum.completed,
		],
	}).notNull(),
	tier: text('tier', {
		enum: [
			EventTierEnum.enum.collegiate,
			EventTierEnum.enum.game_changers,
			EventTierEnum.enum.offseason,
			EventTierEnum.enum.t3,
			EventTierEnum.enum.vcl,
			EventTierEnum.enum.vct,
		],
	}),
	title: text('title').notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	url: text('url').notNull(),
});

export const articles = sqliteTable('articles', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	id: integer('id').primaryKey(),
	publishedAt: integer('published_at', { mode: 'timestamp' }).notNull(),
	regionName: text('region_name'),
	// TODO(@nurodev): Replace `length` with `enum` from `RegionCodeEnum`
	regionCode: text('region_code', { length: 2 }).notNull(),
	title: text('title').notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	url: text('url').notNull(),
});
