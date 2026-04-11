// Core
export { createPayKit, isPayKitInstance } from '~/core/create-paykit';
export { PayKitError, isPayKitError } from '~/core/errors';
export { PAYKIT_ERROR_CODES } from '~/core/error-codes';
export type { PayKitErrorCode } from '~/core/error-codes';
export type { PayKitLogger, LogLevel } from '~/core/logger';
export type { PayKitContext } from '~/core/context';

// Database
export { createDatabase } from '~/database/index';
export type { PayKitDatabase } from '~/database/index';

// Schema DSL
export { feature, plan } from '~/types/schema';
export type {
	FeatureIdFromPlans,
	FeatureType,
	MeteredFeatureConfig,
	MeteredResetInterval,
	NormalizedFeature,
	NormalizedPlan,
	NormalizedPlanFeature,
	NormalizedSchema,
	PayKitFeature,
	PayKitFeatureDefinition,
	PayKitFeatureInclude,
	PayKitPlan,
	PayKitPlanConfig,
	PayKitPlansModule,
	PlanIdFromPlans,
	PlanPrice,
	PriceInterval,
} from '~/types/schema';

// Options & Instance
export type {
	PayKitOptions,
	PayKitLoggingOptions,
	PayKitTestingOptions,
} from '~/types/options';
export type {
	CheckInput,
	CheckResult,
	CustomerPortalInput,
	CustomerPortalResult,
	DeleteCustomerInput,
	GetCustomerInput,
	HandleWebhookInput,
	ListCustomersInput,
	PayKitAPI,
	PayKitInstance,
	ReportInput,
	ReportResult,
	SubscribeInput,
	SubscribeResult,
	UpsertCustomerInput,
} from '~/types/instance';

// Models
export type {
	Customer,
	Entitlement,
	Feature,
	Invoice,
	Metadata,
	PaymentMethod,
	Product,
	ProductFeature,
	Subscription,
	SubscriptionStatus,
	WebhookEvent,
} from '~/types/models';

// Customer types
export type {
	CustomerEntitlement,
	CustomerSubscription,
	CustomerWithDetails,
	ListCustomersResult,
} from '~/customer/customer.types';

// Events
export type {
	NormalizedWebhookEvent,
	PayKitEventMap,
	WebhookAction,
} from '~/types/events';

// Provider
export type {
	PayKitProvider,
	ProviderCustomer,
	ProviderCustomerMap,
	ProviderInvoice,
	ProviderPaymentMethod,
	ProviderRequiredAction,
	ProviderSubscription,
	ProviderSubscriptionResult,
	ProviderTestClock,
	StripeProviderConfig,
	StripeProviderOptions,
	StripeRuntime,
} from '~/providers/provider';

// Stripe runtime
export { createStripeRuntime } from '~/providers/stripe';

// Product sync
export { dryRunSyncProducts, syncProducts } from '~/product/product-sync.service';
export type { SyncProductResult } from '~/product/product-sync.service';
