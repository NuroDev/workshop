import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const events = sqliteTable('events', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	dateEnd: integer('date_end', { mode: 'timestamp' }),
	dateStart: integer('date_start', { mode: 'timestamp' }),
	id: integer('id').primaryKey(),
	logo: text('logo').notNull(),
	prize: real('prize'),
	regionCode: text('region_code', {
		enum: [
			'ar', // Argentina
			'au', // Australia
			'br', // Brazil
			'ca', // Canada
			'cn', // China
			'de', // Germany
			'dk', // Denmark
			'es', // Spain
			'eu', // Europe
			'fr', // France
			'id', // Indonesia
			'in', // India
			'is', // Iceland
			'jp', // Japan
			'kr', // Korea
			'mx', // Mexico
			'my', // Malaysia
			'ph', // Philippines
			'ru', // Russia
			'th', // Thailand
			'tr', // Turkey
			'tw', // Taiwan
			'un', // United Nation
			'us', // United States
			'vn', // Vietnam
		],
	}).notNull(),
	status: text('status', { enum: ['completed', 'upcoming'] }).notNull(),
	title: text('title').notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	url: text('url').notNull(),
});
