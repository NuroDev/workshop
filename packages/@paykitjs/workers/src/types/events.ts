import type { ProviderInvoice, ProviderSubscription } from '~/providers/provider';

export type WebhookAction =
	| 'subscription.canceled'
	| 'subscription.created'
	| 'subscription.deleted'
	| 'subscription.payment_failed'
	| 'subscription.renewed'
	| 'subscription.updated';

export interface NormalizedWebhookEvent {
	action: WebhookAction;
	invoice?: ProviderInvoice | null;
	providerEventId: string;
	raw: Record<string, unknown>;
	subscription?: ProviderSubscription | null;
}

export interface PayKitEventMap {
	'subscription.canceled': {
		customerId: string;
		subscriptionId: string;
	};
	'subscription.created': {
		customerId: string;
		planId: string;
		subscriptionId: string;
	};
	'subscription.deleted': {
		customerId: string;
		subscriptionId: string;
	};
	'subscription.payment_failed': {
		customerId: string;
		subscriptionId: string;
	};
	'subscription.renewed': {
		customerId: string;
		subscriptionId: string;
	};
	'subscription.updated': {
		customerId: string;
		subscriptionId: string;
	};
}
