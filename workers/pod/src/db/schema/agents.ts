import { sql } from 'drizzle-orm';
import {
	type AnySQLiteColumn,
	index,
	integer,
	sqliteTable,
	text,
} from 'drizzle-orm/sqlite-core';

export const agents = sqliteTable(
	'agents',
	{
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.default(sql`(unixepoch() * 1000)`),
		deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
		id: text('id').primaryKey(),
		model: text('model').notNull(),
		name: text('name').notNull(),
		// Self-reference for the org chart. The annotated return type is required
		// because Drizzle's column inference can't see this column's own type yet.
		parentAgentId: text('parent_agent_id').references(
			(): AnySQLiteColumn => agents.id,
		),
		persona: text('persona').notNull().default(''),
		role: text('role').notNull(),
	},
	(table) => [index('agents_parent_idx').on(table.parentAgentId)],
);
