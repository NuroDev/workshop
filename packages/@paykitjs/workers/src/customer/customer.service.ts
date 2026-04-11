import { and, count, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { PayKitContext } from '~/core/context';
import { PayKitError } from '~/core/errors';
import type { PayKitDatabase } from '~/database/index';
import {
	customer,
	entitlement,
	invoice,
	paymentMethod,
	subscription,
} from '~/database/schema';
import type { ProviderCustomer, ProviderCustomerMap } from '~/providers/provider';
import type { Customer } from '~/types/models';

import type {
	CustomerEntitlement,
	CustomerSubscription,
	CustomerWithDetails,
	ListCustomersResult,
} from './customer.types';

// --- Lookups ---

export async function getCustomerById(
	database: PayKitDatabase,
	customerId: string,
): Promise<Customer | null> {
	const row = await database.query.customer.findFirst({
		where: and(eq(customer.id, customerId), isNull(customer.deletedAt)),
	});
	return row ?? null;
}

export async function findCustomerByProviderCustomerId(
	database: PayKitDatabase,
	input: { providerCustomerId: string; providerId: string },
): Promise<Customer | null> {
	// In SQLite, JSONB is stored as TEXT. We query the JSON path.
	const row = await database.query.customer.findFirst({
		where: and(
			sql`json_extract(${customer.provider}, '$.' || ${input.providerId} || '.id') = ${input.providerCustomerId}`,
			isNull(customer.deletedAt),
		),
	});
	return row ?? null;
}

// --- Sync / Upsert ---

export async function syncCustomer(
	database: PayKitDatabase,
	input: {
		email?: string;
		id: string;
		metadata?: Record<string, string>;
		name?: string;
	},
): Promise<Customer> {
	const now = new Date();

	const existing = await getCustomerById(database, input.id);

	if (existing) {
		await database
			.update(customer)
			.set({
				email: input.email ?? existing.email,
				metadata: input.metadata ?? existing.metadata,
				name: input.name ?? existing.name,
				updatedAt: now,
			})
			.where(eq(customer.id, input.id));

		return {
			...existing,
			email: input.email ?? existing.email,
			metadata: input.metadata ?? existing.metadata,
			name: input.name ?? existing.name,
			updatedAt: now,
		};
	}

	const newCustomer = {
		createdAt: now,
		deletedAt: null,
		email: input.email ?? null,
		id: input.id,
		metadata: input.metadata ?? null,
		name: input.name ?? null,
		provider: {} as ProviderCustomerMap,
		updatedAt: now,
	};

	await database.insert(customer).values(newCustomer);
	return newCustomer;
}

export async function syncCustomerWithDefaults(
	ctx: PayKitContext,
	input: {
		email?: string;
		id: string;
		metadata?: Record<string, string>;
		name?: string;
	},
): Promise<Customer> {
	const syncedCustomer = await syncCustomer(ctx.database, input);

	// Ensure the customer exists in the provider
	await upsertProviderCustomer(ctx, syncedCustomer.id);

	// Ensure default plans are assigned
	await ensureDefaultPlansForCustomer(ctx, syncedCustomer.id);

	return syncedCustomer;
}

// --- Provider mapping ---

export async function upsertProviderCustomer(
	ctx: PayKitContext,
	customerId: string,
): Promise<ProviderCustomer> {
	const customerRow = await getCustomerById(ctx.database, customerId);
	if (!customerRow) {
		throw new PayKitError('CUSTOMER_NOT_FOUND');
	}

	const providerMap = (customerRow.provider ?? {}) as ProviderCustomerMap;
	const existing = providerMap[ctx.provider.id];

	if (existing) return existing;

	const { providerCustomer } = await ctx.stripe.upsertCustomer({
		email: customerRow.email ?? undefined,
		id: customerId,
		metadata: (customerRow.metadata as Record<string, string>) ?? undefined,
		name: customerRow.name ?? undefined,
	});

	await setProviderCustomer(
		ctx.database,
		customerId,
		ctx.provider.id,
		providerCustomer,
	);

	return providerCustomer;
}

export async function setProviderCustomer(
	database: PayKitDatabase,
	customerId: string,
	providerId: string,
	providerCustomer: ProviderCustomer,
): Promise<void> {
	const customerRow = await getCustomerById(database, customerId);
	if (!customerRow) return;

	const providerMap = (customerRow.provider ?? {}) as ProviderCustomerMap;
	providerMap[providerId] = providerCustomer;

	await database
		.update(customer)
		.set({ provider: providerMap, updatedAt: new Date() })
		.where(eq(customer.id, customerId));
}

export function getProviderCustomerId(
	customerRow: Customer,
	providerId: string,
): string | null {
	const providerMap = (customerRow.provider ?? {}) as ProviderCustomerMap;
	return providerMap[providerId]?.id ?? null;
}

// --- Default plans ---

async function ensureDefaultPlansForCustomer(
	ctx: PayKitContext,
	customerId: string,
): Promise<void> {
	const defaultPlans = ctx.plans.plans.filter((p) => p.isDefault);
	if (defaultPlans.length === 0) return;

	for (const defaultPlan of defaultPlans) {
		// Check if customer already has an active subscription in this group
		const existingSubscriptions = await ctx.database.query.subscription.findMany({
			where: and(
				eq(subscription.customerId, customerId),
				inArray(subscription.status, ['active', 'trialing']),
			),
		});

		if (existingSubscriptions.length > 0) continue;

		const { subscribeToPlan } = await import('~/subscription/subscription.service');
		await subscribeToPlan(ctx, {
			customerId,
			planId: defaultPlan.id,
		});
	}
}

// --- Customer with details ---

export async function getCustomerWithDetails(
	ctx: PayKitContext,
	customerId: string,
): Promise<CustomerWithDetails | null> {
	const customerRow = await getCustomerById(ctx.database, customerId);
	if (!customerRow) return null;

	const subscriptions = await getCustomerSubscriptions(ctx.database, customerId);
	const entitlements = await getCustomerEntitlements(ctx.database, customerId);

	return {
		...customerRow,
		entitlements,
		subscriptions,
	};
}

async function getCustomerSubscriptions(
	database: PayKitDatabase,
	customerId: string,
): Promise<Array<CustomerSubscription>> {
	const rows = await database
		.select({
			cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
			currentPeriodEnd: subscription.currentPeriodEndAt,
			currentPeriodStart: subscription.currentPeriodStartAt,
			planId: sql<string>`${subscription.productInternalId}`,
			status: subscription.status,
		})
		.from(subscription)
		.where(
			and(
				eq(subscription.customerId, customerId),
				inArray(subscription.status, ['active', 'trialing']),
			),
		);

	return rows.map((row) => ({
		cancelAtPeriodEnd: row.cancelAtPeriodEnd,
		currentPeriodEnd: row.currentPeriodEnd,
		currentPeriodStart: row.currentPeriodStart,
		planId: row.planId,
		status: row.status,
	}));
}

async function getCustomerEntitlements(
	database: PayKitDatabase,
	customerId: string,
): Promise<Record<string, CustomerEntitlement>> {
	const rows = await database
		.select({
			balance: entitlement.balance,
			featureId: entitlement.featureId,
			limit: entitlement.limit,
			nextResetAt: entitlement.nextResetAt,
		})
		.from(entitlement)
		.innerJoin(subscription, eq(entitlement.subscriptionId, subscription.id))
		.where(
			and(
				eq(entitlement.customerId, customerId),
				inArray(subscription.status, ['active', 'trialing']),
			),
		);

	const result: Record<string, CustomerEntitlement> = {};

	for (const row of rows) {
		const existing = result[row.featureId];
		const limit = row.limit ?? 0;
		const balance = row.balance ?? 0;
		const unlimited = row.limit === null;

		if (existing) {
			existing.balance += balance;
			existing.limit += limit;
			existing.usage = existing.limit - existing.balance;
			if (unlimited) existing.unlimited = true;
			if (
				row.nextResetAt &&
				(!existing.nextResetAt || row.nextResetAt < existing.nextResetAt)
			) {
				existing.nextResetAt = row.nextResetAt;
			}
		} else {
			result[row.featureId] = {
				balance,
				featureId: row.featureId,
				limit,
				nextResetAt: row.nextResetAt,
				unlimited,
				usage: limit - balance,
			};
		}
	}

	return result;
}

// --- Delete ---

export async function deleteCustomerFromDatabase(
	database: PayKitDatabase,
	customerId: string,
): Promise<void> {
	await database.delete(entitlement).where(eq(entitlement.customerId, customerId));
	await database.delete(invoice).where(eq(invoice.customerId, customerId));
	await database.delete(paymentMethod).where(eq(paymentMethod.customerId, customerId));
	await database.delete(subscription).where(eq(subscription.customerId, customerId));
	await database.delete(customer).where(eq(customer.id, customerId));
}

export async function hardDeleteCustomer(
	ctx: PayKitContext,
	customerId: string,
): Promise<void> {
	const customerRow = await getCustomerById(ctx.database, customerId);
	if (!customerRow) {
		throw new PayKitError('CUSTOMER_NOT_FOUND');
	}

	// Cancel active provider subscriptions
	const providerCustomerId = getProviderCustomerId(customerRow, ctx.provider.id);
	if (providerCustomerId) {
		const activeSubs = await ctx.stripe.listActiveSubscriptions({
			providerCustomerId,
		});
		for (const sub of activeSubs) {
			await ctx.stripe.cancelSubscription({
				providerSubscriptionId: sub.providerSubscriptionId,
			});
		}
		await ctx.stripe.deleteCustomer({ providerCustomerId });
	}

	await deleteCustomerFromDatabase(ctx.database, customerId);
}

// --- List ---

export async function listCustomers(
	ctx: PayKitContext,
	input: { cursor?: string; limit?: number },
): Promise<ListCustomersResult> {
	const limit = input.limit ?? 20;
	const offset = input.cursor ? parseInt(input.cursor, 10) : 0;

	const [totalResult] = await ctx.database
		.select({ count: count() })
		.from(customer)
		.where(isNull(customer.deletedAt));

	const total = totalResult?.count ?? 0;

	const rows = await ctx.database.query.customer.findMany({
		limit: limit + 1,
		offset,
		where: isNull(customer.deletedAt),
	});

	const hasMore = rows.length > limit;
	const data = rows.slice(0, limit);

	const customerDetails: Array<CustomerWithDetails> = [];
	for (const row of data) {
		const details = await getCustomerWithDetails(ctx, row.id);
		if (details) customerDetails.push(details);
	}

	return {
		data: customerDetails,
		hasMore,
		limit,
		offset,
		total,
	};
}
