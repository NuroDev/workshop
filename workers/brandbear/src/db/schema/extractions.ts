import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { EXTRACTION_METHODS } from '~/lib/types';

export const extractions = sqliteTable(
	'extractions',
	{
		domain: text('domain').notNull(),
		errorCode: text('error_code'),
		errorMessage: text('error_message'),
		finishedAt: integer('finished_at', {
			mode: 'timestamp',
		}),
		id: text('id').primaryKey(),
		source: text('source', {
			enum: EXTRACTION_METHODS,
		}).notNull(),
		startedAt: integer('started_at', {
			mode: 'timestamp',
		}).notNull(),
		status: text('status', {
			enum: ['failed', 'ok', 'partial', 'queued', 'running'],
		}).notNull(),
		workflowInstanceId: text('workflow_instance_id'),
	},
	(table) => [
		index('extractions_domain_started_idx').on(table.domain, table.startedAt),
	],
);
