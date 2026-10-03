import { env } from 'cloudflare:workers';
import { type DrizzleD1Database, drizzle } from 'drizzle-orm/d1';

import * as schema from '#db/schema/index';

/**
 * Creates a Drizzle instance bound to the test D1 database.
 * Must be called inside a test (within request context).
 */
export function getTestDb(): DrizzleD1Database<typeof schema> {
	return drizzle(env.DB, { schema });
}

/**
 * Seeds the database with a test user via direct DB insert.
 * Uses a random ID to avoid collisions between tests.
 */
export async function seedTestUser(db: ReturnType<typeof getTestDb>): Promise<{
	email: string;
	id: string;
	name: string;
}> {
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
