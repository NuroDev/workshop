import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { CUSTOM_DOMAIN_STATUSES } from '../enums';
import { tenants } from './tenants';

export const customDomains = sqliteTable('custom_domains', {
	cfCustomHostnameId: text('cf_custom_hostname_id'),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	hostname: text('hostname').notNull().unique(),
	id: text('id').primaryKey(),
	status: text('status', { enum: CUSTOM_DOMAIN_STATUSES }).notNull().default('pending'),
	tenantId: text('tenant_id')
		.notNull()
		.references(() => tenants.id, { onDelete: 'cascade' }),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
});

export const customDomainsRelations = relations(customDomains, ({ one }) => ({
	tenant: one(tenants, {
		fields: [customDomains.tenantId],
		references: [tenants.id],
	}),
}));
