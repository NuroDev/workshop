import type {
	CheckResult,
	CustomerWithDetails,
	ReportResult,
	SubscribeResult,
} from '@paykitjs/workers';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { z } from 'zod';
import { getAuth } from '~/lib/auth/server';
import { paykit } from '~/lib/billing';
import type { plans } from '~/lib/billing/plans';

type PlanId = (typeof plans)[number]['id'];
type FeatureId =
	| 'priority-support'
	| 'shared-links'
	| 'storage'
	| 'uploads'
	| 'version-history';

async function requireUserId(): Promise<string> {
	const headers = getRequestHeaders();
	const auth = getAuth();
	const session = await auth.api.getSession({ headers });
	if (!session) throw new Error('Unauthorized');
	return session.user.id;
}

/**
 * Get the current user's billing details (subscriptions + entitlements).
 */
export const getBillingDetails = createServerFn({ method: 'GET' }).handler(
	async (): Promise<CustomerWithDetails | null> => {
		const userId = await requireUserId();

		const customer = await paykit.getCustomer({ customerId: userId });
		return customer as CustomerWithDetails | null;
	},
);

/**
 * Subscribe to a plan. Returns a payment URL for paid plans (Stripe Checkout).
 */
export const subscribeToPlan = createServerFn({ method: 'POST' })
	.inputValidator((data: unknown) =>
		z
			.object({
				cancelUrl: z.string().url().optional(),
				planId: z.string(),
				successUrl: z.string().url(),
			})
			.parse(data),
	)
	.handler(async ({ data }): Promise<SubscribeResult> => {
		const userId = await requireUserId();

		// Ensure the customer record exists
		await paykit.upsertCustomer({ id: userId });

		return paykit.subscribe({
			cancelUrl: data.cancelUrl,
			customerId: userId,
			planId: data.planId as PlanId,
			successUrl: data.successUrl,
		});
	});

/**
 * Open the Stripe customer portal for managing subscriptions.
 */
export const openCustomerPortal = createServerFn({ method: 'POST' })
	.inputValidator((data: unknown) =>
		z.object({ returnUrl: z.string().url() }).parse(data),
	)
	.handler(async ({ data }): Promise<{ url: string }> => {
		const userId = await requireUserId();

		return paykit.customerPortal({
			customerId: userId,
			returnUrl: data.returnUrl,
		});
	});

/**
 * Check if the current user has access to a feature.
 */
export const checkFeature = createServerFn({ method: 'POST' })
	.inputValidator((data: unknown) =>
		z
			.object({
				amount: z.number().int().positive().optional(),
				featureId: z.string(),
			})
			.parse(data),
	)
	.handler(async ({ data }): Promise<CheckResult> => {
		const userId = await requireUserId();

		return paykit.check({
			customerId: userId,
			featureId: data.featureId as FeatureId,
		});
	});

/**
 * Report feature usage (decrement entitlement balance).
 */
export const reportUsage = createServerFn({ method: 'POST' })
	.inputValidator((data: unknown) =>
		z
			.object({
				amount: z.number().int().positive().optional(),
				featureId: z.string(),
			})
			.parse(data),
	)
	.handler(async ({ data }): Promise<ReportResult> => {
		const userId = await requireUserId();

		return paykit.report({
			amount: data.amount ?? 1,
			customerId: userId,
			featureId: data.featureId as FeatureId,
		});
	});
