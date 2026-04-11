import type { Subscription } from '~/types/models';

export interface SubscribeContext {
	currentSubscription: Subscription | null;
	isDowngrade: boolean;
	isLocal: boolean;
	isSamePlan: boolean;
	isUpgrade: boolean;
	providerPriceId: string | null;
	targetProductInternalId: string;
}

export interface SubscribeResult {
	paymentUrl: string | null;
	subscriptionId: string | null;
}

export interface SubscribeInput {
	cancelUrl?: string;
	customerId: string;
	forceCheckout?: boolean;
	planId: string;
	successUrl?: string;
}
