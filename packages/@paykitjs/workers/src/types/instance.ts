import type { PayKitContext } from '~/core/context';

import type { PayKitOptions } from './options';
import type { FeatureIdFromPlans, PlanIdFromPlans } from './schema';

// Resolve plan ID type from options
type PlanIdFromOptions<TOptions extends PayKitOptions> = [
	PlanIdFromPlans<TOptions['plans']>,
] extends [never]
	? string
	: PlanIdFromPlans<TOptions['plans']>;

// Resolve feature ID type from options
type FeatureIdFromOptions<TOptions extends PayKitOptions> = [
	FeatureIdFromPlans<TOptions['plans']>,
] extends [never]
	? string
	: FeatureIdFromPlans<TOptions['plans']>;

// --- Server-side API method types ---

export interface SubscribeInput<TOptions extends PayKitOptions = PayKitOptions> {
	cancelUrl?: string;
	customerId: string;
	forceCheckout?: boolean;
	planId: PlanIdFromOptions<TOptions>;
	successUrl: string;
}

export interface SubscribeResult {
	paymentUrl: string | null;
	subscriptionId: string | null;
}

export interface CustomerPortalInput {
	customerId: string;
	returnUrl: string;
}

export interface CustomerPortalResult {
	url: string;
}

export interface UpsertCustomerInput {
	email?: string;
	id: string;
	metadata?: Record<string, string>;
	name?: string;
}

export interface GetCustomerInput {
	customerId: string;
}

export interface DeleteCustomerInput {
	customerId: string;
}

export interface ListCustomersInput {
	cursor?: string;
	limit?: number;
}

export interface CheckInput<TOptions extends PayKitOptions = PayKitOptions> {
	amount?: number;
	customerId: string;
	featureId: FeatureIdFromOptions<TOptions>;
}

export interface CheckResult {
	access: boolean;
	balance: number | null;
	limit: number | null;
}

export interface ReportInput<TOptions extends PayKitOptions = PayKitOptions> {
	amount: number;
	customerId: string;
	featureId: FeatureIdFromOptions<TOptions>;
}

export interface ReportResult {
	balance: number | null;
	success: boolean;
}

export interface HandleWebhookInput {
	body: string;
	headers: Record<string, string>;
	providerId: string;
}

// --- PayKit API interface ---

export interface PayKitAPI<TOptions extends PayKitOptions = PayKitOptions> {
	check(input: CheckInput<TOptions>): Promise<CheckResult>;
	customerPortal(input: CustomerPortalInput): Promise<CustomerPortalResult>;
	deleteCustomer(input: DeleteCustomerInput): Promise<void>;
	getCustomer(input: GetCustomerInput): Promise<unknown>;
	handleWebhook(input: HandleWebhookInput): Promise<void>;
	listCustomers(input: ListCustomersInput): Promise<unknown>;
	report(input: ReportInput<TOptions>): Promise<ReportResult>;
	subscribe(input: SubscribeInput<TOptions>): Promise<SubscribeResult>;
	upsertCustomer(input: UpsertCustomerInput): Promise<unknown>;
}

// --- PayKit Instance ---

export interface PayKitInstance<
	TOptions extends PayKitOptions = PayKitOptions,
> extends PayKitAPI<TOptions> {
	$context: Promise<PayKitContext>;
	$infer: {
		featureId: FeatureIdFromOptions<TOptions>;
		planId: PlanIdFromOptions<TOptions>;
	};
	handler: (request: Request) => Promise<Response>;
	options: TOptions;
}
