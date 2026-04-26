import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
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
