import { sql } from 'drizzle-orm';
import {
	type AnySQLiteColumn,
	index,
	integer,
	sqliteTable,
	text,
} from 'drizzle-orm/sqlite-core';

import { agents } from './agents';

export const TICKET_STATUSES = [
	'backlog',
	'in_progress',
	'awaiting_approval',
	'done',
	'rejected',
] as const;

export const tickets = sqliteTable(
	'tickets',
	{
		assigneeAgentId: text('assignee_agent_id')
			.notNull()
			.references(() => agents.id),
		body: text('body').notNull().default(''),
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.default(sql`(unixepoch() * 1000)`),
		// 'operator' for the human; otherwise an agent id.
		createdBy: text('created_by').notNull(),
		id: text('id').primaryKey(),
		parentTicketId: text('parent_ticket_id').references(
			(): AnySQLiteColumn => tickets.id,
		),
		status: text('status', { enum: TICKET_STATUSES }).notNull().default('backlog'),
		title: text('title').notNull(),
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
			.notNull()
			.default(sql`(unixepoch() * 1000)`),
	},
	(table) => [
		index('tickets_assignee_status_idx').on(table.assigneeAgentId, table.status),
		index('tickets_parent_idx').on(table.parentTicketId),
	],
);
