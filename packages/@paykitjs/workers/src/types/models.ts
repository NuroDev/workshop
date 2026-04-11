import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type * as schema from '~/database/schema';

// Select types (what you get back from queries)
export type Customer = InferSelectModel<typeof schema.customer>;
export type Entitlement = InferSelectModel<typeof schema.entitlement>;
export type Feature = InferSelectModel<typeof schema.feature>;
export type Invoice = InferSelectModel<typeof schema.invoice>;
export type Metadata = InferSelectModel<typeof schema.metadata>;
export type PaymentMethod = InferSelectModel<typeof schema.paymentMethod>;
export type Product = InferSelectModel<typeof schema.product>;
export type ProductFeature = InferSelectModel<typeof schema.productFeature>;
export type Subscription = InferSelectModel<typeof schema.subscription>;
export type WebhookEvent = InferSelectModel<typeof schema.webhookEvent>;

// Insert types (what you provide for inserts)
export type NewCustomer = InferInsertModel<typeof schema.customer>;
export type NewEntitlement = InferInsertModel<typeof schema.entitlement>;
export type NewFeature = InferInsertModel<typeof schema.feature>;
export type NewInvoice = InferInsertModel<typeof schema.invoice>;
export type NewMetadata = InferInsertModel<typeof schema.metadata>;
export type NewPaymentMethod = InferInsertModel<typeof schema.paymentMethod>;
export type NewProduct = InferInsertModel<typeof schema.product>;
export type NewProductFeature = InferInsertModel<typeof schema.productFeature>;
export type NewSubscription = InferInsertModel<typeof schema.subscription>;
export type NewWebhookEvent = InferInsertModel<typeof schema.webhookEvent>;

// Subscription status enum
export type SubscriptionStatus =
	| 'active'
	| 'canceled'
	| 'ended'
	| 'incomplete'
	| 'past_due'
	| 'scheduled'
	| 'trialing'
	| 'unpaid';

// Feature types
export type FeatureType = 'boolean' | 'metered';

// Invoice types
export type InvoiceStatus = 'draft' | 'open' | 'paid' | 'uncollectible' | 'void';
export type InvoiceType = 'one_off' | 'subscription';

// Webhook event statuses
export type WebhookEventStatus = 'failed' | 'pending' | 'processed';
