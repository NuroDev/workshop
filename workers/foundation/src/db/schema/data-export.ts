import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { user } from './auth';

export const dataExport = sqliteTable(
	'data_export',
	{
		completedAt: integer('completed_at', { mode: 'timestamp' }),
		createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
		downloadToken: text('download_token').unique(),
		errorMessage: text('error_message'),
		expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
		id: text('id').primaryKey(),
		r2Key: text('r2_key'),
		sizeBytes: integer('size_bytes'),
		status: text('status', {
			enum: ['pending', 'running', 'ready', 'failed', 'expired'],
		})
			.notNull()
			.default('pending'),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		workflowInstanceId: text('workflow_instance_id'),
	},
	(table) => [
		index('data_export_user_created_idx').on(table.userId, table.createdAt),
		// Enforce at most one in-flight export per user so double-clicks can't race the rate-limit check.
		uniqueIndex('data_export_user_active_idx')
			.on(table.userId)
			.where(sql`${table.status} IN ('pending', 'running')`),
	],
);
