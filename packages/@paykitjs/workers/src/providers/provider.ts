import type { NormalizedWebhookEvent } from '~/types/events';

export interface ProviderCustomer {
	frozenTime?: string;
	id: string;
	testClockId?: string;
}

export type ProviderCustomerMap = Record<string, ProviderCustomer>;

export interface ProviderTestClock {
	frozenTime: Date;
	id: string;
	name?: string | null;
	status: string;
}

export interface ProviderPaymentMethod {
	expiryMonth?: number;
	expiryYear?: number;
	isDefault?: boolean;
	last4?: string;
	providerMethodId: string;
	type: string;
}

export interface ProviderInvoice {
	currency: string;
	hostedUrl?: string | null;
	periodEndAt?: Date | null;
	periodStartAt?: Date | null;
	providerInvoiceId: string;
	status: string | null;
	totalAmount: number;
}

export interface ProviderRequiredAction {
	clientSecret?: string;
	paymentIntentId?: string;
	type: string;
}

export interface ProviderSubscription {
	cancelAtPeriodEnd: boolean;
	canceledAt?: Date | null;
	currentPeriodEndAt?: Date | null;
	currentPeriodStartAt?: Date | null;
	endedAt?: Date | null;
	providerPriceId?: string | null;
	providerSubscriptionId: string;
	providerSubscriptionScheduleId?: string | null;
	status: string;
}

export interface ProviderSubscriptionResult {
	invoice?: ProviderInvoice | null;
	paymentUrl: string | null;
	providerCheckoutSessionId?: string;
	requiredAction?: ProviderRequiredAction | null;
	subscription?: ProviderSubscription | null;
}

export interface StripeRuntime {
	advanceTestClock(data: {
		frozenTime: Date;
		testClockId: string;
	}): Promise<ProviderTestClock>;

	attachPaymentMethod(data: {
		providerCustomerId: string;
		returnURL: string;
	}): Promise<{ url: string }>;

	cancelSubscription(data: {
		currentPeriodEndAt?: Date | null;
		providerSubscriptionId: string;
		providerSubscriptionScheduleId?: string | null;
	}): Promise<ProviderSubscriptionResult>;

	createInvoice(data: {
		autoAdvance?: boolean;
		lines: Array<{ amount: number; description: string }>;
		providerCustomerId: string;
	}): Promise<ProviderInvoice>;

	createPortalSession(data: {
		providerCustomerId: string;
		returnUrl: string;
	}): Promise<{ url: string }>;

	createSubscription(data: {
		providerCustomerId: string;
		providerPriceId: string;
	}): Promise<ProviderSubscriptionResult>;

	createSubscriptionCheckout(data: {
		cancelUrl?: string;
		metadata?: Record<string, string>;
		providerCustomerId: string;
		providerPriceId: string;
		successUrl: string;
	}): Promise<{ paymentUrl: string; providerCheckoutSessionId: string }>;

	deleteCustomer(data: { providerCustomerId: string }): Promise<void>;

	detachPaymentMethod(data: { providerMethodId: string }): Promise<void>;

	getTestClock(data: { testClockId: string }): Promise<ProviderTestClock>;

	handleWebhook(data: {
		body: string;
		headers: Record<string, string>;
	}): Promise<Array<NormalizedWebhookEvent>>;

	listActiveSubscriptions(data: {
		providerCustomerId: string;
	}): Promise<Array<{ providerSubscriptionId: string }>>;

	resumeSubscription(data: {
		providerSubscriptionId: string;
		providerSubscriptionScheduleId?: string | null;
	}): Promise<ProviderSubscriptionResult>;

	scheduleSubscriptionChange(data: {
		providerPriceId?: string | null;
		providerSubscriptionId: string;
		providerSubscriptionScheduleId?: string | null;
	}): Promise<ProviderSubscriptionResult>;

	syncProduct(data: {
		existingProviderPriceId?: string | null;
		existingProviderProductId?: string | null;
		id: string;
		name: string;
		priceAmount: number;
		priceInterval?: string | null;
	}): Promise<{ providerPriceId: string; providerProductId: string }>;

	updateSubscription(data: {
		providerPriceId: string;
		providerSubscriptionId: string;
	}): Promise<ProviderSubscriptionResult>;

	upsertCustomer(data: {
		createTestClock?: boolean;
		email?: string;
		id: string;
		metadata?: Record<string, string>;
		name?: string;
	}): Promise<{ providerCustomer: ProviderCustomer }>;
}

export interface StripeProviderOptions {
	currency?: string;
	secretKey: string;
	webhookSecret: string;
}

export interface StripeProviderConfig extends StripeProviderOptions {
	id: string;
	kind: 'stripe';
	/**
	 * Internal test hook to stub the Stripe runtime without a network client.
	 */
	runtime?: StripeRuntime;
}

export type PayKitProvider = StripeProviderConfig;
