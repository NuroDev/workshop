import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import * as schema from '~/database/schema';

import { getTestDb } from './helpers';

describe('database schema', () => {
	it('should insert and retrieve a customer', async () => {
		const db = getTestDb();
		const now = new Date();

		await db.insert(schema.customer).values({
			createdAt: now,
			email: 'test@example.com',
			id: 'cust_1',
			metadata: { tier: 'pro' },
			name: 'Test User',
			provider: {},
			updatedAt: now,
		});

		const result = await db.query.customer.findFirst({
			where: eq(schema.customer.id, 'cust_1'),
		});

		expect(result).toBeDefined();
		expect(result!.id).toBe('cust_1');
		expect(result!.email).toBe('test@example.com');
		expect(result!.name).toBe('Test User');
		expect(result!.metadata).toEqual({ tier: 'pro' });
	});

	it('should insert and retrieve a feature', async () => {
		const db = getTestDb();

		await db.insert(schema.feature).values({
			id: 'storage',
			type: 'metered',
		});

		const result = await db.query.feature.findFirst({
			where: eq(schema.feature.id, 'storage'),
		});

		expect(result).toBeDefined();
		expect(result!.id).toBe('storage');
		expect(result!.type).toBe('metered');
	});

	it('should insert a product with JSON provider data', async () => {
		const db = getTestDb();
		const now = new Date();

		await db.insert(schema.product).values({
			createdAt: now,
			group: 'main',
			id: 'pro',
			internalId: 'prod_1',
			isDefault: false,
			name: 'Pro Plan',
			priceAmount: 1999,
			priceInterval: 'month',
			provider: {
				stripe: { priceId: 'price_123', productId: 'prod_123' },
			},
			updatedAt: now,
		});

		const result = await db.query.product.findFirst({
			where: eq(schema.product.internalId, 'prod_1'),
		});

		expect(result).toBeDefined();
		expect(result!.name).toBe('Pro Plan');
		expect(result!.priceAmount).toBe(1999);
		const providerMap = result!.provider as Record<
			string,
			{ priceId: string; productId: string }
		>;
		expect(providerMap.stripe.productId).toBe('prod_123');
	});

	it('should insert a subscription with boolean columns', async () => {
		const db = getTestDb();
		const now = new Date();

		await db.insert(schema.subscription).values({
			cancelAtPeriodEnd: false,
			canceled: false,
			createdAt: now,
			customerId: 'cust_1',
			id: 'sub_1',
			productInternalId: 'prod_1',
			startedAt: now,
			status: 'active',
			updatedAt: now,
		});

		const result = await db.query.subscription.findFirst({
			where: eq(schema.subscription.id, 'sub_1'),
		});

		expect(result).toBeDefined();
		expect(result!.status).toBe('active');
		expect(result!.canceled).toBe(false);
		expect(result!.cancelAtPeriodEnd).toBe(false);
	});

	it('should insert entitlements with balance tracking', async () => {
		const db = getTestDb();
		const now = new Date();

		await db.insert(schema.entitlement).values({
			balance: 100,
			createdAt: now,
			customerId: 'cust_1',
			featureId: 'storage',
			id: 'ent_1',
			limit: 100,
			subscriptionId: 'sub_1',
			updatedAt: now,
		});

		const result = await db.query.entitlement.findFirst({
			where: eq(schema.entitlement.id, 'ent_1'),
		});

		expect(result).toBeDefined();
		expect(result!.balance).toBe(100);
		expect(result!.limit).toBe(100);
		expect(result!.featureId).toBe('storage');
	});

	it('should handle webhook events with unique constraints', async () => {
		const db = getTestDb();
		const now = new Date();

		await db.insert(schema.webhookEvent).values({
			id: 'wh_1',
			payload: { test: true },
			providerEventId: 'evt_123',
			providerId: 'stripe',
			receivedAt: now,
			status: 'processed',
			type: 'subscription.created',
		});

		// Inserting same provider + event should conflict
		const result = await db
			.insert(schema.webhookEvent)
			.values({
				id: 'wh_2',
				payload: { test: true },
				providerEventId: 'evt_123',
				providerId: 'stripe',
				receivedAt: now,
				status: 'pending',
				type: 'subscription.created',
			})
			.onConflictDoNothing()
			.returning();

		expect(result).toHaveLength(0);
	});
});
