import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import type { ProviderCustomerMap } from '~/providers/provider';

// Shared column helpers for SQLite (timestamps stored as integer epoch seconds)
const createdAt = integer('created_at', { mode: 'timestamp' })
	.notNull()
	.$defaultFn(() => new Date());
const updatedAt = integer('updated_at', { mode: 'timestamp' })
	.notNull()
	.$defaultFn(() => new Date())
	.$onUpdateFn(() => new Date());

// -------------------------------------------------------------------
// Customer
// -------------------------------------------------------------------
export const customer = sqliteTable(
	'paykit_customer',
	{
		createdAt,
		deletedAt: integer('deleted_at', { mode: 'timestamp' }),
		email: text('email'),
		id: text('id').primaryKey(),
		metadata: text('metadata', { mode: 'json' }).$type<Record<
			string,
			string
		> | null>(),
		name: text('name'),
		provider: text('provider', { mode: 'json' })
			.$type<ProviderCustomerMap>()
			.notNull()
			.default({}),
		updatedAt,
	},
	(table) => [index('paykit_customer_deleted_at_idx').on(table.deletedAt)],
);

// -------------------------------------------------------------------
// Payment Method
// -------------------------------------------------------------------
export const paymentMethod = sqliteTable(
	'paykit_payment_method',
	{
		createdAt,
		customerId: text('customer_id')
			.notNull()
			.references(() => customer.id),
		deletedAt: integer('deleted_at', { mode: 'timestamp' }),
		id: text('id').primaryKey(),
		isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
		providerData: text('provider_data', { mode: 'json' })
			.$type<Record<string, unknown>>()
			.notNull(),
		providerId: text('provider_id').notNull(),
		updatedAt,
	},
	(table) => [
		index('paykit_payment_method_customer_idx').on(table.customerId, table.deletedAt),
		index('paykit_payment_method_provider_idx').on(table.providerId),
	],
);

// -------------------------------------------------------------------
// Feature
// -------------------------------------------------------------------
export const feature = sqliteTable('paykit_feature', {
	createdAt,
	id: text('id').primaryKey(),
	type: text('type').notNull(),
	updatedAt,
});

// -------------------------------------------------------------------
// Product
// -------------------------------------------------------------------
type ProviderProductMap = Record<string, { priceId: string | null; productId: string }>;

export const product = sqliteTable(
	'paykit_product',
	{
		createdAt,
		group: text('group').notNull().default(''),
		hash: text('hash'),
		id: text('id').notNull(),
		internalId: text('internal_id').primaryKey(),
		isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
		name: text('name').notNull(),
		priceAmount: integer('price_amount'),
		priceInterval: text('price_interval'),
		provider: text('provider', { mode: 'json' })
			.$type<ProviderProductMap>()
			.notNull()
			.default({}),
		updatedAt,
		version: integer('version').notNull().default(1),
	},
	(table) => [
		uniqueIndex('paykit_product_id_version_unique').on(table.id, table.version),
		index('paykit_product_default_idx').on(table.isDefault),
	],
);

// -------------------------------------------------------------------
// Product Feature (join table)
// -------------------------------------------------------------------
export const productFeature = sqliteTable(
	'paykit_product_feature',
	{
		config: text('config', { mode: 'json' }).$type<Record<string, unknown> | null>(),
		createdAt,
		featureId: text('feature_id')
			.notNull()
			.references(() => feature.id),
		limit: integer('limit'),
		productInternalId: text('product_internal_id')
			.notNull()
			.references(() => product.internalId),
		resetInterval: text('reset_interval'),
		updatedAt,
	},
	(table) => [
		primaryKey({ columns: [table.productInternalId, table.featureId] }),
		index('paykit_product_feature_feature_idx').on(table.featureId),
	],
);

// -------------------------------------------------------------------
// Subscription
// -------------------------------------------------------------------
export const subscription = sqliteTable(
	'paykit_subscription',
	{
		cancelAtPeriodEnd: integer('cancel_at_period_end', { mode: 'boolean' })
			.notNull()
			.default(false),
		canceled: integer('canceled', { mode: 'boolean' }).notNull().default(false),
		canceledAt: integer('canceled_at', { mode: 'timestamp' }),
		createdAt,
		currentPeriodEndAt: integer('current_period_end_at', { mode: 'timestamp' }),
		currentPeriodStartAt: integer('current_period_start_at', { mode: 'timestamp' }),
		customerId: text('customer_id')
			.notNull()
			.references(() => customer.id),
		endedAt: integer('ended_at', { mode: 'timestamp' }),
		id: text('id').primaryKey(),
		productInternalId: text('product_internal_id')
			.notNull()
			.references(() => product.internalId),
		providerData: text('provider_data', { mode: 'json' }).$type<Record<
			string,
			unknown
		> | null>(),
		providerId: text('provider_id'),
		quantity: integer('quantity').notNull().default(1),
		scheduledProductId: text('scheduled_product_id'),
		startedAt: integer('started_at', { mode: 'timestamp' }),
		status: text('status').notNull(),
		trialEndsAt: integer('trial_ends_at', { mode: 'timestamp' }),
		updatedAt,
	},
	(table) => [
		index('paykit_subscription_customer_status_idx').on(
			table.customerId,
			table.status,
			table.endedAt,
		),
		index('paykit_subscription_product_idx').on(table.productInternalId),
		index('paykit_subscription_provider_idx').on(table.providerId),
	],
);

// -------------------------------------------------------------------
// Entitlement
// -------------------------------------------------------------------
export const entitlement = sqliteTable(
	'paykit_entitlement',
	{
		balance: integer('balance'),
		createdAt,
		customerId: text('customer_id')
			.notNull()
			.references(() => customer.id),
		featureId: text('feature_id')
			.notNull()
			.references(() => feature.id),
		id: text('id').primaryKey(),
		limit: integer('limit'),
		nextResetAt: integer('next_reset_at', { mode: 'timestamp' }),
		subscriptionId: text('subscription_id').references(() => subscription.id),
		updatedAt,
	},
	(table) => [
		index('paykit_entitlement_subscription_idx').on(table.subscriptionId),
		index('paykit_entitlement_customer_feature_idx').on(
			table.customerId,
			table.featureId,
		),
		index('paykit_entitlement_next_reset_idx').on(table.nextResetAt),
	],
);

// -------------------------------------------------------------------
// Invoice
// -------------------------------------------------------------------
export const invoice = sqliteTable(
	'paykit_invoice',
	{
		amount: integer('amount').notNull(),
		createdAt,
		currency: text('currency').notNull(),
		customerId: text('customer_id')
			.notNull()
			.references(() => customer.id),
		description: text('description'),
		hostedUrl: text('hosted_url'),
		id: text('id').primaryKey(),
		periodEndAt: integer('period_end_at', { mode: 'timestamp' }),
		periodStartAt: integer('period_start_at', { mode: 'timestamp' }),
		providerData: text('provider_data', { mode: 'json' })
			.$type<Record<string, unknown>>()
			.notNull(),
		providerId: text('provider_id').notNull(),
		status: text('status').notNull(),
		subscriptionId: text('subscription_id').references(() => subscription.id),
		type: text('type').notNull(),
		updatedAt,
	},
	(table) => [
		index('paykit_invoice_customer_idx').on(table.customerId, table.createdAt),
		index('paykit_invoice_subscription_idx').on(table.subscriptionId),
		index('paykit_invoice_provider_idx').on(table.providerId),
	],
);

// -------------------------------------------------------------------
// Metadata (temporary checkout session data)
// -------------------------------------------------------------------
export const metadata = sqliteTable(
	'paykit_metadata',
	{
		createdAt,
		data: text('data', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
		expiresAt: integer('expires_at', { mode: 'timestamp' }),
		id: text('id').primaryKey(),
		providerCheckoutSessionId: text('provider_checkout_session_id'),
		providerId: text('provider_id').notNull(),
		type: text('type').notNull(),
	},
	(table) => [
		uniqueIndex('paykit_metadata_checkout_session_unique').on(
			table.providerId,
			table.providerCheckoutSessionId,
		),
	],
);

// -------------------------------------------------------------------
// Webhook Event
// -------------------------------------------------------------------
export const webhookEvent = sqliteTable(
	'paykit_webhook_event',
	{
		error: text('error'),
		id: text('id').primaryKey(),
		payload: text('payload', { mode: 'json' })
			.$type<Record<string, unknown>>()
			.notNull(),
		processedAt: integer('processed_at', { mode: 'timestamp' }),
		providerEventId: text('provider_event_id').notNull(),
		providerId: text('provider_id').notNull(),
		receivedAt: integer('received_at', { mode: 'timestamp' }).notNull(),
		status: text('status').notNull(),
		traceId: text('trace_id'),
		type: text('type').notNull(),
	},
	(table) => [
		uniqueIndex('paykit_webhook_event_provider_unique').on(
			table.providerId,
			table.providerEventId,
		),
		index('paykit_webhook_event_status_idx').on(table.providerId, table.status),
	],
);
