import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { describe, expect, it } from 'vitest';
import * as schema from '~/db/schema';

import { getTestDb, seedTestPds, seedTestUser } from './helpers';

describe('PDS provisioning (D1 layer)', () => {
	it('should create a PDS instance with correct fields', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);

		const pds = await seedTestPds(db, user.id);

		const instance = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pds.pdsId))
			.get();

		expect(instance).toBeDefined();
		expect(instance?.status).toBe('active');
		expect(instance?.userId).toBe(user.id);
		expect(instance?.did).toMatch(/^did:web:/);
		expect(instance?.signingKeyPublic).toBeTruthy();
		expect(instance?.dispatchScriptName).toMatch(/^pds-/);
		expect(instance?.r2BucketName).toMatch(/^pds-blobs-/);
		expect(instance?.dataLocation).toBe('auto');
		expect(instance?.tier).toBe('free');
	});

	it('should create a verified subdomain during provisioning', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);

		const pds = await seedTestPds(db, user.id);

		const domains = await db
			.select()
			.from(schema.pdsDomain)
			.where(eq(schema.pdsDomain.pdsInstanceId, pds.pdsId));

		expect(domains).toHaveLength(1);
		expect(domains[0].domain).toBe(pds.pdsHostname);
		expect(domains[0].type).toBe('subdomain');
		expect(domains[0].verificationStatus).toBe('verified');
		expect(domains[0].isPrimary).toBe(true);
	});

	it('should set data location correctly', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);

		const pds = await seedTestPds(db, user.id, { dataLocation: 'eu' });

		const instance = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pds.pdsId))
			.get();

		expect(instance?.dataLocation).toBe('eu');
	});

	it('should reject duplicate PDS hostnames', async () => {
		const db = getTestDb();
		const user1 = await seedTestUser(db);
		const user2 = await seedTestUser(db);

		const hostname = `dup-${crypto.randomUUID().slice(0, 8)}`;
		const pdsHostname = `${hostname}.pds.atmosphere.build`;
		const now = new Date();

		await db.insert(schema.pdsInstance).values({
			createdAt: now,
			did: `did:web:${pdsHostname}`,
			dispatchScriptName: `pds-${hostname}`,
			handle: pdsHostname,
			id: `pds_${nanoid()}`,
			pdsHostname,
			r2BucketName: `pds-blobs-${hostname}`,
			signingKeyPublic: 'zTestKey1',
			status: 'active',
			updatedAt: now,
			userId: user1.id,
		});

		// Same hostname should fail (unique constraint)
		await expect(
			db.insert(schema.pdsInstance).values({
				createdAt: now,
				did: `did:web:${pdsHostname}`,
				dispatchScriptName: `pds-${hostname}-2`,
				handle: pdsHostname,
				id: `pds_${nanoid()}`,
				pdsHostname,
				r2BucketName: `pds-blobs-${hostname}-2`,
				signingKeyPublic: 'zTestKey2',
				status: 'active',
				updatedAt: now,
				userId: user2.id,
			}),
		).rejects.toThrow();
	});

	it('should enforce one PDS per user via unique index', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);
		const now = new Date();

		await seedTestPds(db, user.id);

		// Second PDS for the same user should fail
		const hostname2 = `second-${crypto.randomUUID().slice(0, 8)}`;
		await expect(
			db.insert(schema.pdsInstance).values({
				createdAt: now,
				did: `did:web:${hostname2}.pds.atmosphere.build`,
				dispatchScriptName: `pds-${hostname2}`,
				handle: `${hostname2}.pds.atmosphere.build`,
				id: `pds_${nanoid()}`,
				pdsHostname: `${hostname2}.pds.atmosphere.build`,
				r2BucketName: `pds-blobs-${hostname2}`,
				signingKeyPublic: 'zTestKey3',
				status: 'active',
				updatedAt: now,
				userId: user.id,
			}),
		).rejects.toThrow();
	});

	it('should allow provisioning and error status transitions', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);

		const pds = await seedTestPds(db, user.id, { status: 'provisioning' });

		// Transition to error
		await db
			.update(schema.pdsInstance)
			.set({
				provisioningError: 'Something went wrong',
				status: 'error',
				updatedAt: new Date(),
			})
			.where(eq(schema.pdsInstance.id, pds.pdsId));

		const errored = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pds.pdsId))
			.get();

		expect(errored?.status).toBe('error');
		expect(errored?.provisioningError).toBe('Something went wrong');

		// Transition to active
		await db
			.update(schema.pdsInstance)
			.set({
				provisioningError: null,
				status: 'active',
				updatedAt: new Date(),
			})
			.where(eq(schema.pdsInstance.id, pds.pdsId));

		const active = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pds.pdsId))
			.get();

		expect(active?.status).toBe('active');
		expect(active?.provisioningError).toBeNull();
	});
});

describe('PDS deletion', () => {
	it('should cascade-delete domains when PDS is deleted', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);

		const pds = await seedTestPds(db, user.id);

		// Verify records exist
		const before = await db
			.select()
			.from(schema.pdsDomain)
			.where(eq(schema.pdsDomain.pdsInstanceId, pds.pdsId));
		expect(before).toHaveLength(1);

		// Delete the PDS
		await db.delete(schema.pdsInstance).where(eq(schema.pdsInstance.id, pds.pdsId));

		// Instance gone
		const afterInstance = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pds.pdsId))
			.get();
		expect(afterInstance).toBeUndefined();

		// Domains cascade-deleted
		const afterDomains = await db
			.select()
			.from(schema.pdsDomain)
			.where(eq(schema.pdsDomain.pdsInstanceId, pds.pdsId));
		expect(afterDomains).toHaveLength(0);
	});

	it('should cascade-delete blob usage when PDS is deleted', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);

		const pds = await seedTestPds(db, user.id);

		// Add usage record
		await db.insert(schema.blobUsage).values({
			createdAt: new Date(),
			date: '2026-04-12',
			id: `bu_${nanoid()}`,
			objectCount: 10,
			pdsInstanceId: pds.pdsId,
			storageBytesUsed: 500_000,
		});

		// Delete PDS
		await db.delete(schema.pdsInstance).where(eq(schema.pdsInstance.id, pds.pdsId));

		// Usage cascade-deleted
		const afterUsage = await db
			.select()
			.from(schema.blobUsage)
			.where(eq(schema.blobUsage.pdsInstanceId, pds.pdsId));
		expect(afterUsage).toHaveLength(0);
	});
});
