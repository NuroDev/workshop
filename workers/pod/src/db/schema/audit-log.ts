import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { agents } from './agents';
import { tickets } from './tickets';

export const AUDIT_ACTIONS = [
	'llm_call',
	'tool_call',
	'delegate',
	'approval_request',
	'approval_resolved',
	'budget_blocked',
] as const;

export const auditLog = sqliteTable(
	'audit_log',
	{
		action: text('action', { enum: AUDIT_ACTIONS }).notNull(),
		agentId: text('agent_id')
			.notNull()
			.references(() => agents.id),
		// Integer cents to avoid float drift across many small LLM calls.
		costCents: integer('cost_cents').notNull().default(0),
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.default(sql`(unixepoch() * 1000)`),
		id: text('id').primaryKey(),
		model: text('model'),
		payloadJson: text('payload_json').notNull().default('{}'),
		ticketId: text('ticket_id').references(() => tickets.id),
		tokensIn: integer('tokens_in').notNull().default(0),
		tokensOut: integer('tokens_out').notNull().default(0),
	},
	(table) => [
		index('audit_log_agent_created_idx').on(table.agentId, table.createdAt),
		index('audit_log_ticket_idx').on(table.ticketId),
	],
);
