import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { describe, expect, it } from 'vitest';
import * as schema from '~/db/schema';

import { getTestDb, seedTestUser } from './helpers';

describe('migration (D1 layer)', () => {
	it('should create a migrated PDS instance with did:plc', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);
		const now = new Date();
		const pdsId = `pds_${nanoid()}`;
		const hostname = `migrate-${crypto.randomUUID().slice(0, 8)}`;
		const pdsHostname = `${hostname}.pds.atmosphere.build`;
		const existingDid = `did:plc:${nanoid(24)}`;

		await db.insert(schema.pdsInstance).values({
			createdAt: now,
			dataLocation: 'auto',
			did: existingDid,
			dispatchScriptName: `pds-${hostname}`,
			handle: 'alice.bsky.social',
			id: pdsId,
			pdsHostname,
			r2BucketName: `pds-blobs-${hostname}`,
			signingKeyPublic: `zTestMigratedKey${nanoid(8)}`,
			status: 'active',
			updatedAt: now,
			userId: user.id,
		});

		const instance = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pdsId))
			.get();

		expect(instance).toBeDefined();
		expect(instance?.did).toBe(existingDid);
		expect(instance?.did).toMatch(/^did:plc:/);
		expect(instance?.handle).toBe('alice.bsky.social');
		expect(instance?.status).toBe('active');
	});

	it('should store migrated PDS with original handle', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);
		const now = new Date();
		const pdsId = `pds_${nanoid()}`;
		const hostname = `mig-${crypto.randomUUID().slice(0, 8)}`;

		await db.insert(schema.pdsInstance).values({
			createdAt: now,
			did: `did:plc:${nanoid(24)}`,
			dispatchScriptName: `pds-${hostname}`,
			handle: 'bob.bsky.social',
			id: pdsId,
			pdsHostname: `${hostname}.pds.atmosphere.build`,
			r2BucketName: `pds-blobs-${hostname}`,
			signingKeyPublic: `zTestKey${nanoid(8)}`,
			status: 'active',
			updatedAt: now,
			userId: user.id,
		});

		const instance = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pdsId))
			.get();

		// Handle is the original Bluesky handle, not the PDS hostname
		expect(instance?.handle).toBe('bob.bsky.social');
		expect(instance?.pdsHostname).toBe(`${hostname}.pds.atmosphere.build`);
	});

	it('should track provisioning -> active status for migrated PDS', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);
		const now = new Date();
		const pdsId = `pds_${nanoid()}`;
		const hostname = `status-${crypto.randomUUID().slice(0, 8)}`;

		await db.insert(schema.pdsInstance).values({
			createdAt: now,
			did: `did:plc:${nanoid(24)}`,
			dispatchScriptName: `pds-${hostname}`,
			handle: 'carol.bsky.social',
			id: pdsId,
			pdsHostname: `${hostname}.pds.atmosphere.build`,
			r2BucketName: `pds-blobs-${hostname}`,
			signingKeyPublic: `zTestKey${nanoid(8)}`,
			status: 'provisioning',
			updatedAt: now,
			userId: user.id,
		});

		// Simulate repo import complete -> activate
		await db
			.update(schema.pdsInstance)
			.set({ status: 'active', updatedAt: new Date() })
			.where(eq(schema.pdsInstance.id, pdsId));

		const active = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pdsId))
			.get();

		expect(active?.status).toBe('active');
	});

	it('should track migration errors', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);
		const now = new Date();
		const pdsId = `pds_${nanoid()}`;
		const hostname = `err-${crypto.randomUUID().slice(0, 8)}`;

		await db.insert(schema.pdsInstance).values({
			createdAt: now,
			did: `did:plc:${nanoid(24)}`,
			dispatchScriptName: `pds-${hostname}`,
			handle: 'dave.bsky.social',
			id: pdsId,
			pdsHostname: `${hostname}.pds.atmosphere.build`,
			r2BucketName: `pds-blobs-${hostname}`,
			signingKeyPublic: `zTestKey${nanoid(8)}`,
			status: 'provisioning',
			updatedAt: now,
			userId: user.id,
		});

		// Simulate migration failure
		await db
			.update(schema.pdsInstance)
			.set({
				provisioningError: 'Failed to export repo: 401 Unauthorized',
				status: 'error',
				updatedAt: new Date(),
			})
			.where(eq(schema.pdsInstance.id, pdsId));

		const errored = await db
			.select()
			.from(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pdsId))
			.get();

		expect(errored?.status).toBe('error');
		expect(errored?.provisioningError).toContain('401 Unauthorized');
	});

	it('should resolve migrated PDS by subdomain hostname', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);
		const now = new Date();
		const pdsId = `pds_${nanoid()}`;
		const hostname = `lookup-${crypto.randomUUID().slice(0, 8)}`;
		const pdsHostname = `${hostname}.pds.atmosphere.build`;
		const did = `did:plc:${nanoid(24)}`;

		await db.batch([
			db.insert(schema.pdsInstance).values({
				createdAt: now,
				did,
				dispatchScriptName: `pds-${hostname}`,
				handle: 'eve.bsky.social',
				id: pdsId,
				pdsHostname,
				r2BucketName: `pds-blobs-${hostname}`,
				signingKeyPublic: `zTestKey${nanoid(8)}`,
				status: 'active',
				updatedAt: now,
				userId: user.id,
			}),
			db.insert(schema.pdsDomain).values({
				createdAt: now,
				domain: pdsHostname,
				id: `dom_${nanoid()}`,
				isPrimary: true,
				pdsInstanceId: pdsId,
				type: 'subdomain',
				updatedAt: now,
				verificationStatus: 'verified',
				verifiedAt: now,
			}),
		]);

		// Simulate hostname resolution (same query as worker.ts)
		const result = await db
			.select({
				did: schema.pdsInstance.did,
				dispatchScriptName: schema.pdsInstance.dispatchScriptName,
				handle: schema.pdsInstance.handle,
			})
			.from(schema.pdsDomain)
			.innerJoin(
				schema.pdsInstance,
				eq(schema.pdsDomain.pdsInstanceId, schema.pdsInstance.id),
			)
			.where(eq(schema.pdsDomain.domain, pdsHostname))
			.limit(1);

		expect(result).toHaveLength(1);
		expect(result[0].did).toBe(did);
		expect(result[0].handle).toBe('eve.bsky.social');
	});
});
