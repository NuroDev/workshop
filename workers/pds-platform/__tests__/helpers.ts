import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { nanoid } from 'nanoid';

import * as schema from '~/db/schema';

/**
 * Creates a Drizzle instance bound to the test D1 database.
 * Must be called inside a test (within request context).
 */
export function getTestDb() {
	return drizzle(env.DB, { schema });
}

/**
 * Seeds the database with a test user via direct DB insert.
 * Uses a random ID to avoid collisions between tests.
 */
export async function seedTestUser(db: ReturnType<typeof getTestDb>) {
	const now = new Date();
	const id = crypto.randomUUID();

	await db.insert(schema.user).values({
		createdAt: now,
		email: `test-${id}@example.com`,
		emailVerified: true,
		id,
		name: 'Test User',
		updatedAt: now,
	});

	return {
		email: `test-${id}@example.com`,
		id,
		name: 'Test User',
	};
}

/**
 * Provision a PDS directly via D1 inserts, bypassing the provisioning
 * pipeline (which depends on @atproto/crypto that doesn't work in Miniflare).
 * Use this in tests that need a PDS instance but aren't testing provisioning itself.
 */
export async function seedTestPds(
	db: ReturnType<typeof getTestDb>,
	userId: string,
	overrides?: Partial<typeof schema.pdsInstance.$inferInsert>,
) {
	const hostname = `test-${crypto.randomUUID().slice(0, 8)}`;
	const pdsHostname = `${hostname}.pds.example.com`;
	const pdsId = `pds_${nanoid()}`;
	const domainId = `dom_${nanoid()}`;
	const now = new Date();

	const instanceValues = {
		createdAt: now,
		dataLocation: 'auto' as const,
		did: `did:web:${pdsHostname}`,
		dispatchScriptName: `pds-${hostname}`,
		handle: pdsHostname,
		id: pdsId,
		pdsHostname,
		r2BucketName: `pds-blobs-${hostname}`,
		signingKeyPublic: `zTestPublicKey${nanoid(8)}`,
		status: 'active' as const,
		updatedAt: now,
		userId,
		...overrides,
	};

	await db.batch([
		db.insert(schema.pdsInstance).values(instanceValues),
		db.insert(schema.pdsDomain).values({
			createdAt: now,
			domain: pdsHostname,
			id: domainId,
			isPrimary: true,
			pdsInstanceId: pdsId,
			type: 'subdomain',
			updatedAt: now,
			verificationStatus: 'verified',
			verifiedAt: now,
		}),
	]);

	return {
		did: instanceValues.did,
		domainId,
		hostname,
		pdsHostname,
		pdsId,
	};
}
