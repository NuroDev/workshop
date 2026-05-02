import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { tickets } from './tickets';

export const COMMENT_AUTHOR_TYPES = ['operator', 'agent'] as const;

export const ticketComments = sqliteTable(
	'ticket_comments',
	{
		// JSON-serialised array of { r2Key, mime, name, sizeBytes }.
		attachmentsJson: text('attachments_json').notNull().default('[]'),
		// Operator user id or agent id.
		authorId: text('author_id').notNull(),
		authorType: text('author_type', { enum: COMMENT_AUTHOR_TYPES }).notNull(),
		body: text('body').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.default(sql`(unixepoch() * 1000)`),
		id: text('id').primaryKey(),
		// JSON for an optional structured proposal (approve/reject card payload).
		structuredProposalJson: text('structured_proposal_json'),
		ticketId: text('ticket_id')
			.notNull()
			.references(() => tickets.id, { onDelete: 'cascade' }),
	},
	(table) => [
		index('ticket_comments_ticket_created_idx').on(table.ticketId, table.createdAt),
	],
);
