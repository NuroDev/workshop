import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';

import * as schema from '#db/schema/index';

import { getTestDb, seedTestUser } from './helpers';

describe('database schema', () => {
	it('should insert and query a user', async () => {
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
	});

	it('should create and read user settings', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);
		const now = new Date();

		await db.insert(schema.userSettings).values({
			createdAt: now,
			id: crypto.randomUUID(),
			theme: 'dark',
			updatedAt: now,
			userId: testUser.id,
		});

		const settings = await db
			.select()
			.from(schema.userSettings)
			.where(eq(schema.userSettings.userId, testUser.id))
			.get();

		expect(settings).toBeDefined();
		expect(settings?.theme).toBe('dark');
	});

	it('should update user settings theme', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);
		const now = new Date();

		await db.insert(schema.userSettings).values({
			createdAt: now,
			id: crypto.randomUUID(),
			theme: 'system',
			updatedAt: now,
			userId: testUser.id,
		});

		await db
			.update(schema.userSettings)
			.set({ theme: 'light', updatedAt: new Date() })
			.where(eq(schema.userSettings.userId, testUser.id));

		const updated = await db
			.select()
			.from(schema.userSettings)
			.where(eq(schema.userSettings.userId, testUser.id))
			.get();

		expect(updated?.theme).toBe('light');
	});

	it('should enforce unique userId on user_settings', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);
		const now = new Date();

		await db.insert(schema.userSettings).values({
			createdAt: now,
			id: crypto.randomUUID(),
			theme: 'system',
			updatedAt: now,
			userId: testUser.id,
		});

		await expect(
			db.insert(schema.userSettings).values({
				createdAt: now,
				id: crypto.randomUUID(),
				theme: 'dark',
				updatedAt: now,
				userId: testUser.id,
			}),
		).rejects.toThrow();
	});
});
