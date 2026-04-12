import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { describe, expect, it } from 'vitest';

import * as schema from '~/db/schema';

import { getTestDb, seedTestPds, seedTestUser } from './helpers';

/**
 * Simulates the hostname resolution logic from worker.ts.
 */
async function resolveHostname(db: ReturnType<typeof getTestDb>, hostname: string) {
	const result = await db
		.select({
			dataLocation: schema.pdsInstance.dataLocation,
			did: schema.pdsInstance.did,
			dispatchScriptName: schema.pdsInstance.dispatchScriptName,
			handle: schema.pdsInstance.handle,
			pdsHostname: schema.pdsInstance.pdsHostname,
			signingKeyPublic: schema.pdsInstance.signingKeyPublic,
		})
		.from(schema.pdsDomain)
		.innerJoin(
			schema.pdsInstance,
			eq(schema.pdsDomain.pdsInstanceId, schema.pdsInstance.id),
		)
		.where(eq(schema.pdsDomain.domain, hostname))
		.limit(1);

	if (result.length === 0) return null;
	return result[0];
}

describe('dispatch hostname resolution', () => {
	it('should resolve a subdomain to the correct PDS', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);

		const pds = await seedTestPds(db, user.id, { dataLocation: 'wnam' });
		const resolved = await resolveHostname(db, pds.pdsHostname);

		expect(resolved).not.toBeNull();
		expect(resolved?.did).toBe(pds.did);
		expect(resolved?.dispatchScriptName).toBe(`pds-${pds.hostname}`);
		expect(resolved?.handle).toBe(pds.pdsHostname);
		expect(resolved?.dataLocation).toBe('wnam');
		expect(resolved?.signingKeyPublic).toBeTruthy();
	});

	it('should resolve a custom domain to the correct PDS', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);

		const pds = await seedTestPds(db, user.id);

		// Add a custom domain pointing to the same PDS
		const customDomain = `pds.${pds.hostname}-custom.com`;
		await db.insert(schema.pdsDomain).values({
			createdAt: new Date(),
			domain: customDomain,
			id: `dom_${nanoid()}`,
			isPrimary: false,
			pdsInstanceId: pds.pdsId,
			type: 'custom',
			updatedAt: new Date(),
			verificationStatus: 'verified',
			verifiedAt: new Date(),
		});

		const resolved = await resolveHostname(db, customDomain);

		expect(resolved).not.toBeNull();
		expect(resolved?.did).toBe(pds.did);
	});

	it('should return null for an unknown hostname', async () => {
		const db = getTestDb();
		const resolved = await resolveHostname(db, 'nonexistent.pds.example.com');
		expect(resolved).toBeNull();
	});

	it('should not resolve a deleted PDS hostname', async () => {
		const db = getTestDb();
		const user = await seedTestUser(db);

		const pds = await seedTestPds(db, user.id);

		// Delete the PDS (cascades to domains)
		await db
			.delete(schema.pdsInstance)
			.where(eq(schema.pdsInstance.id, pds.pdsId));

		const resolved = await resolveHostname(db, pds.pdsHostname);
		expect(resolved).toBeNull();
	});
});
