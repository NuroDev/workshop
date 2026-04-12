import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { describe, expect, it } from 'vitest';

import * as schema from '~/db/schema';

import { getTestDb, seedTestPds, seedTestUser } from './helpers';

describe('blob usage tracking', () => {
	async function setupPds() {
		const db = getTestDb();
		const user = await seedTestUser(db);
		const pds = await seedTestPds(db, user.id);
		return { db, pdsId: pds.pdsId };
	}

	it('should insert a daily blob usage snapshot', async () => {
		const { db, pdsId } = await setupPds();
		const today = new Date().toISOString().split('T')[0];

		await db.insert(schema.blobUsage).values({
			createdAt: new Date(),
			date: today,
			id: `bu_${nanoid()}`,
			objectCount: 42,
			pdsInstanceId: pdsId,
			storageBytesUsed: 1_048_576,
		});

		const usage = await db
			.select()
			.from(schema.blobUsage)
			.where(eq(schema.blobUsage.pdsInstanceId, pdsId))
			.get();

		expect(usage).toBeDefined();
		expect(usage?.objectCount).toBe(42);
		expect(usage?.storageBytesUsed).toBe(1_048_576);
		expect(usage?.date).toBe(today);
	});

	it('should upsert on conflict (same instance + date)', async () => {
		const { db, pdsId } = await setupPds();
		const today = new Date().toISOString().split('T')[0];

		// Initial insert
		await db.insert(schema.blobUsage).values({
			createdAt: new Date(),
			date: today,
			id: `bu_${nanoid()}`,
			objectCount: 10,
			pdsInstanceId: pdsId,
			storageBytesUsed: 500_000,
		});

		// Upsert with updated values
		await db
			.insert(schema.blobUsage)
			.values({
				createdAt: new Date(),
				date: today,
				id: `bu_${nanoid()}`,
				objectCount: 25,
				pdsInstanceId: pdsId,
				storageBytesUsed: 1_200_000,
			})
			.onConflictDoUpdate({
				set: {
					objectCount: 25,
					storageBytesUsed: 1_200_000,
				},
				target: [schema.blobUsage.pdsInstanceId, schema.blobUsage.date],
			});

		const rows = await db
			.select()
			.from(schema.blobUsage)
			.where(eq(schema.blobUsage.pdsInstanceId, pdsId));

		// Should be exactly 1 row, not 2
		expect(rows).toHaveLength(1);
		expect(rows[0].objectCount).toBe(25);
		expect(rows[0].storageBytesUsed).toBe(1_200_000);
	});

	it('should allow different dates for the same instance', async () => {
		const { db, pdsId } = await setupPds();

		await db.insert(schema.blobUsage).values({
			createdAt: new Date(),
			date: '2026-04-10',
			id: `bu_${nanoid()}`,
			objectCount: 5,
			pdsInstanceId: pdsId,
			storageBytesUsed: 100_000,
		});

		await db.insert(schema.blobUsage).values({
			createdAt: new Date(),
			date: '2026-04-11',
			id: `bu_${nanoid()}`,
			objectCount: 8,
			pdsInstanceId: pdsId,
			storageBytesUsed: 200_000,
		});

		const rows = await db
			.select()
			.from(schema.blobUsage)
			.where(eq(schema.blobUsage.pdsInstanceId, pdsId));

		expect(rows).toHaveLength(2);
	});

	it('should cascade-delete usage when PDS is deleted', async () => {
		const { db, pdsId } = await setupPds();

		await db.insert(schema.blobUsage).values({
			createdAt: new Date(),
			date: '2026-04-12',
			id: `bu_${nanoid()}`,
			objectCount: 10,
			pdsInstanceId: pdsId,
			storageBytesUsed: 500_000,
		});

		// Delete PDS
		await db
			.delete(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pdsId));

		const rows = await db
			.select()
			.from(schema.blobUsage)
			.where(eq(schema.blobUsage.pdsInstanceId, pdsId));

		expect(rows).toHaveLength(0);
	});
});
