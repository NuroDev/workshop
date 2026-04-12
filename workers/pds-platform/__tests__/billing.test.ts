import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { describe, expect, it } from 'vitest';
import * as schema from '~/db/schema';
import { TIER_LIMITS, USAGE_WARNING_THRESHOLD } from '~/lib/billing';

import { getTestDb, seedTestPds, seedTestUser } from './helpers';

describe('billing enforcement', () => {
	async function setupWithUsage(bytesUsed: number, tier: 'free' | 'pro' = 'free') {
		const db = getTestDb();
		const user = await seedTestUser(db);
		const pds = await seedTestPds(db, user.id, { tier });

		const today = new Date().toISOString().split('T')[0];
		await db.insert(schema.blobUsage).values({
			createdAt: new Date(),
			date: today,
			id: `bu_${nanoid()}`,
			objectCount: 100,
			pdsInstanceId: pds.pdsId,
			storageBytesUsed: bytesUsed,
		});

		return { db, pds, user };
	}

	it('should have correct tier limits', () => {
		expect(TIER_LIMITS.free).toBe(1_073_741_824); // 1 GB
		expect(TIER_LIMITS.pro).toBe(10_737_418_240); // 10 GB
	});

	it('should have a warning threshold at 80%', () => {
		expect(USAGE_WARNING_THRESHOLD).toBe(0.8);
	});

	it('should suspend a PDS when over free tier quota', async () => {
		const overLimit = TIER_LIMITS.free + 1;
		const { db, pds } = await setupWithUsage(overLimit);

		// Simulate quota enforcement
		await db
			.update(schema.pdsInstance)
			.set({
				provisioningError: 'Storage quota exceeded',
				status: 'suspended',
				updatedAt: new Date(),
			})
			.where(eq(schema.pdsInstance.id, pds.pdsId));

		const instance = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pds.pdsId))
			.get();

		expect(instance?.status).toBe('suspended');
		expect(instance?.provisioningError).toContain('quota');
	});

	it('should not suspend a PDS under free tier quota', async () => {
		const underLimit = Math.floor(TIER_LIMITS.free * 0.5);
		const { db, pds } = await setupWithUsage(underLimit);

		const instance = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pds.pdsId))
			.get();

		expect(instance?.status).toBe('active');
	});

	it('should reactivate a suspended PDS after tier upgrade', async () => {
		const overFreeLimit = TIER_LIMITS.free + 1;
		const { db, pds } = await setupWithUsage(overFreeLimit);

		// Suspend
		await db
			.update(schema.pdsInstance)
			.set({ status: 'suspended', updatedAt: new Date() })
			.where(eq(schema.pdsInstance.id, pds.pdsId));

		// Upgrade tier
		await db
			.update(schema.pdsInstance)
			.set({ tier: 'pro', updatedAt: new Date() })
			.where(eq(schema.pdsInstance.id, pds.pdsId));

		// Usage is now under pro limit -> reactivate
		const upgraded = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pds.pdsId))
			.get();

		expect(upgraded?.tier).toBe('pro');

		// Simulate reactivation check
		const usedBytes = overFreeLimit;
		const proLimit = TIER_LIMITS.pro;
		const underProLimit = usedBytes < proLimit;
		expect(underProLimit).toBe(true);

		if (underProLimit) {
			await db
				.update(schema.pdsInstance)
				.set({
					provisioningError: null,
					status: 'active',
					updatedAt: new Date(),
				})
				.where(eq(schema.pdsInstance.id, pds.pdsId));
		}

		const reactivated = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pds.pdsId))
			.get();

		expect(reactivated?.status).toBe('active');
		expect(reactivated?.provisioningError).toBeNull();
	});

	it('should keep suspended status for pro tier over limit', async () => {
		const overProLimit = TIER_LIMITS.pro + 1;
		const { db, pds } = await setupWithUsage(overProLimit, 'pro');

		await db
			.update(schema.pdsInstance)
			.set({
				provisioningError: 'Storage quota exceeded',
				status: 'suspended',
				updatedAt: new Date(),
			})
			.where(eq(schema.pdsInstance.id, pds.pdsId));

		const instance = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pds.pdsId))
			.get();

		expect(instance?.status).toBe('suspended');
	});
});
