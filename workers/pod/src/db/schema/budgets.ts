import { sql } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { agents } from './agents';

export const budgets = sqliteTable('budgets', {
	agentId: text('agent_id')
		.primaryKey()
		.references(() => agents.id, { onDelete: 'cascade' }),
	currentPeriodSpentCents: integer('current_period_spent_cents').notNull().default(0),
	monthlyLimitCents: integer('monthly_limit_cents').notNull(),
	periodStart: integer('period_start', { mode: 'timestamp_ms' })
		.notNull()
		.default(sql`(unixepoch() * 1000)`),
});
