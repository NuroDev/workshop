import { and, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { describe, expect, it } from 'vitest';

import * as schema from '~/db/schema';

import { getTestDb, seedTestPds, seedTestUser } from './helpers';

describe('custom domain management', () => {
	async function setupPds() {
		const db = getTestDb();
		const user = await seedTestUser(db);
		const pds = await seedTestPds(db, user.id);
		return { db, pds, user };
	}

	it('should add a custom domain with pending verification', async () => {
		const { db, pds } = await setupPds();
		const now = new Date();
		const domainId = `dom_${nanoid()}`;
		const verificationToken = `pds-verify=${nanoid(32)}`;

		await db.insert(schema.pdsDomain).values({
			createdAt: now,
			domain: 'pds.custom-domain.com',
			id: domainId,
			isPrimary: false,
			pdsInstanceId: pds.pdsId,
			type: 'custom',
			updatedAt: now,
			verificationStatus: 'pending',
			verificationToken,
		});

		const domain = await db
			.select()
			.from(schema.pdsDomain)
			.where(eq(schema.pdsDomain.id, domainId))
			.get();

		expect(domain).toBeDefined();
		expect(domain?.type).toBe('custom');
		expect(domain?.verificationStatus).toBe('pending');
		expect(domain?.verificationToken).toBe(verificationToken);
		expect(domain?.isPrimary).toBe(false);
	});

	it('should enforce unique domain constraint', async () => {
		const { db, pds } = await setupPds();
		const now = new Date();
		const domain = `unique-${crypto.randomUUID().slice(0, 8)}.example.com`;

		await db.insert(schema.pdsDomain).values({
			createdAt: now,
			domain,
			id: `dom_${nanoid()}`,
			isPrimary: false,
			pdsInstanceId: pds.pdsId,
			type: 'custom',
			updatedAt: now,
			verificationStatus: 'pending',
		});

		await expect(
			db.insert(schema.pdsDomain).values({
				createdAt: now,
				domain,
				id: `dom_${nanoid()}`,
				isPrimary: false,
				pdsInstanceId: pds.pdsId,
				type: 'custom',
				updatedAt: now,
				verificationStatus: 'pending',
			}),
		).rejects.toThrow();
	});

	it('should update verification status to verified', async () => {
		const { db, pds } = await setupPds();
		const now = new Date();
		const domainId = `dom_${nanoid()}`;

		await db.insert(schema.pdsDomain).values({
			createdAt: now,
			domain: `verify-${crypto.randomUUID().slice(0, 8)}.example.com`,
			id: domainId,
			isPrimary: false,
			pdsInstanceId: pds.pdsId,
			type: 'custom',
			updatedAt: now,
			verificationStatus: 'pending',
			verificationToken: 'pds-verify=test',
		});

		await db
			.update(schema.pdsDomain)
			.set({
				updatedAt: new Date(),
				verificationStatus: 'verified',
				verifiedAt: new Date(),
			})
			.where(eq(schema.pdsDomain.id, domainId));

		const updated = await db
			.select()
			.from(schema.pdsDomain)
			.where(eq(schema.pdsDomain.id, domainId))
			.get();

		expect(updated?.verificationStatus).toBe('verified');
		expect(updated?.verifiedAt).toBeDefined();
	});

	it('should remove a custom domain without affecting the subdomain', async () => {
		const { db, pds } = await setupPds();
		const now = new Date();
		const customDomainId = `dom_${nanoid()}`;

		await db.insert(schema.pdsDomain).values({
			createdAt: now,
			domain: `removable-${crypto.randomUUID().slice(0, 8)}.example.com`,
			id: customDomainId,
			isPrimary: false,
			pdsInstanceId: pds.pdsId,
			type: 'custom',
			updatedAt: now,
			verificationStatus: 'pending',
		});

		// Should have 2 domains now (subdomain + custom)
		const before = await db
			.select()
			.from(schema.pdsDomain)
			.where(eq(schema.pdsDomain.pdsInstanceId, pds.pdsId));
		expect(before).toHaveLength(2);

		// Delete only the custom domain
		await db
			.delete(schema.pdsDomain)
			.where(
				and(
					eq(schema.pdsDomain.id, customDomainId),
					eq(schema.pdsDomain.type, 'custom'),
				),
			);

		// Should have 1 domain (subdomain only)
		const after = await db
			.select()
			.from(schema.pdsDomain)
			.where(eq(schema.pdsDomain.pdsInstanceId, pds.pdsId));
		expect(after).toHaveLength(1);
		expect(after[0].type).toBe('subdomain');
	});

	it('should cascade-delete domains when PDS is deleted', async () => {
		const { db, pds } = await setupPds();
		const now = new Date();

		// Add a custom domain
		await db.insert(schema.pdsDomain).values({
			createdAt: now,
			domain: `cascade-${crypto.randomUUID().slice(0, 8)}.example.com`,
			id: `dom_${nanoid()}`,
			isPrimary: false,
			pdsInstanceId: pds.pdsId,
			type: 'custom',
			updatedAt: now,
			verificationStatus: 'pending',
		});

		// Verify 2 domains exist
		const before = await db
			.select()
			.from(schema.pdsDomain)
			.where(eq(schema.pdsDomain.pdsInstanceId, pds.pdsId));
		expect(before).toHaveLength(2);

		// Delete the PDS
		await db
			.delete(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pds.pdsId));

		// All domains should be gone
		const after = await db
			.select()
			.from(schema.pdsDomain)
			.where(eq(schema.pdsDomain.pdsInstanceId, pds.pdsId));
		expect(after).toHaveLength(0);
	});
});
