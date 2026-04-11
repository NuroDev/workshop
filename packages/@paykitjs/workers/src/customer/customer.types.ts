import type { Customer } from '~/types/models';

export interface CustomerEntitlement {
	balance: number;
	featureId: string;
	limit: number;
	nextResetAt: Date | null;
	unlimited: boolean;
	usage: number;
}

export interface CustomerSubscription {
	cancelAtPeriodEnd: boolean;
	currentPeriodEnd: Date | null;
	currentPeriodStart: Date | null;
	planId: string;
	status: string;
}

export interface CustomerWithDetails extends Customer {
	entitlements: Record<string, CustomerEntitlement>;
	subscriptions: Array<CustomerSubscription>;
}

export interface ListCustomersResult {
	data: Array<CustomerWithDetails>;
	hasMore: boolean;
	limit: number;
	offset: number;
	total: number;
}
