import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const news = sqliteTable('news', {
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
