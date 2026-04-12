import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { TENANT_PLANS, TENANT_STATUSES } from '../enums';
import { customDomains } from './custom-domains';

export const tenants = sqliteTable('tenants', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	customDomain: text('custom_domain'),
	d1DatabaseId: text('d1_database_id').notNull(),
	d1DatabaseName: text('d1_database_name').notNull(),
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	ownerEmail: text('owner_email').notNull(),
	plan: text('plan', { enum: TENANT_PLANS }).notNull().default('trial'),
	r2BucketName: text('r2_bucket_name').notNull(),
	slug: text('slug').notNull().unique(),
	status: text('status', { enum: TENANT_STATUSES }).notNull().default('provisioning'),
	stripeCustomerId: text('stripe_customer_id'),
	stripeSubscriptionId: text('stripe_subscription_id'),
	trialEndsAt: integer('trial_ends_at', { mode: 'timestamp' }),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
});

export const tenantsRelations = relations(tenants, ({ many }) => ({
	customDomains: many(customDomains),
}));
