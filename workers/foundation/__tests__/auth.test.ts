import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';

import * as schema from '#db/schema/index';

import { getTestDb, seedTestUser } from './helpers';

describe('auth schema', () => {
	it('should create a user with all required fields', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);

		const result = await db
			.select()
			.from(schema.user)
			.where(eq(schema.user.id, testUser.id))
			.get();

		expect(result).toBeDefined();
		expect(result?.email).toBe(testUser.email);
		expect(result?.name).toBe('Test User');
		expect(result?.emailVerified).toBe(true);
		expect(result?.createdAt).toBeInstanceOf(Date);
		expect(result?.updatedAt).toBeInstanceOf(Date);
	});

	it('should create a session linked to a user', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);
		const now = new Date();

		await db.insert(schema.session).values({
			createdAt: now,
			expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
			id: crypto.randomUUID(),
			ipAddress: '127.0.0.1',
			token: crypto.randomUUID(),
			updatedAt: now,
			userAgent: 'test-agent',
			userId: testUser.id,
		});

		const sessions = await db
			.select()
			.from(schema.session)
			.where(eq(schema.session.userId, testUser.id))
			.all();

		expect(sessions).toHaveLength(1);
		expect(sessions[0].userId).toBe(testUser.id);
		expect(sessions[0].expiresAt).toBeInstanceOf(Date);
	});

	it('should create an account linked to a user', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);
		const now = new Date();

		await db.insert(schema.account).values({
			accountId: testUser.id,
			createdAt: now,
			id: crypto.randomUUID(),
			password: 'hashed-password',
			providerId: 'credential',
			updatedAt: now,
			userId: testUser.id,
		});

		const accounts = await db
			.select()
			.from(schema.account)
			.where(eq(schema.account.userId, testUser.id))
			.all();

		expect(accounts).toHaveLength(1);
		expect(accounts[0].providerId).toBe('credential');
	});

	it('should cascade delete sessions when user is deleted', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);
		const now = new Date();

		const sessionId = crypto.randomUUID();
		await db.insert(schema.session).values({
			createdAt: now,
			expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
			id: sessionId,
			token: crypto.randomUUID(),
			updatedAt: now,
			userId: testUser.id,
		});

		// Delete user
		await db.delete(schema.user).where(eq(schema.user.id, testUser.id));

		// Session should be gone
		const session = await db
			.select()
			.from(schema.session)
			.where(eq(schema.session.id, sessionId))
			.get();

		expect(session).toBeUndefined();
	});

	it('should enforce unique email on users', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);
		const now = new Date();

		await expect(
			db.insert(schema.user).values({
				createdAt: now,
				email: testUser.email,
				emailVerified: false,
				id: crypto.randomUUID(),
				name: 'Duplicate',
				updatedAt: now,
			}),
		).rejects.toThrow();
	});
});
