import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { z } from 'zod';

import * as schema from '#db/schema/index';

import { getTestDb, seedTestUser } from './helpers';

// Duplicate the schema here to avoid importing #lib/theme.ts which pulls in
// @tanstack/react-start server functions that can't resolve in test runtime.
const ThemeSchema = z.enum(['system', 'light', 'dark']);

describe('theme', () => {
	describe('ThemeSchema validation', () => {
		it('should accept valid theme values', () => {
			expect(ThemeSchema.parse('system')).toBe('system');
			expect(ThemeSchema.parse('light')).toBe('light');
			expect(ThemeSchema.parse('dark')).toBe('dark');
		});

		it('should reject invalid theme values', () => {
			expect(() => ThemeSchema.parse('blue')).toThrow();
			expect(() => ThemeSchema.parse('')).toThrow();
			expect(() => ThemeSchema.parse(123)).toThrow();
		});
	});

	describe('user_settings table', () => {
		it('should default theme to system', async () => {
			const db = getTestDb();
			const testUser = await seedTestUser(db);

			await db.insert(schema.userSettings).values({
				createdAt: new Date(),
				id: crypto.randomUUID(),
				updatedAt: new Date(),
				userId: testUser.id,
			});

			const settings = await db
				.select()
				.from(schema.userSettings)
				.where(eq(schema.userSettings.userId, testUser.id))
				.get();

			expect(settings?.theme).toBe('system');
		});

		it('should store light theme', async () => {
			const db = getTestDb();
			const testUser = await seedTestUser(db);

			await db.insert(schema.userSettings).values({
				createdAt: new Date(),
				id: crypto.randomUUID(),
				theme: 'light',
				updatedAt: new Date(),
				userId: testUser.id,
			});

			const settings = await db
				.select()
				.from(schema.userSettings)
				.where(eq(schema.userSettings.userId, testUser.id))
				.get();

			expect(settings?.theme).toBe('light');
		});

		it('should store dark theme', async () => {
			const db = getTestDb();
			const testUser = await seedTestUser(db);

			await db.insert(schema.userSettings).values({
				createdAt: new Date(),
				id: crypto.randomUUID(),
				theme: 'dark',
				updatedAt: new Date(),
				userId: testUser.id,
			});

			const settings = await db
				.select()
				.from(schema.userSettings)
				.where(eq(schema.userSettings.userId, testUser.id))
				.get();

			expect(settings?.theme).toBe('dark');
		});

		it('should cascade delete settings when user is deleted', async () => {
			const db = getTestDb();
			const testUser = await seedTestUser(db);
			const settingsId = crypto.randomUUID();

			await db.insert(schema.userSettings).values({
				createdAt: new Date(),
				id: settingsId,
				theme: 'dark',
				updatedAt: new Date(),
				userId: testUser.id,
			});

			await db.delete(schema.user).where(eq(schema.user.id, testUser.id));

			const result = await db
				.select()
				.from(schema.userSettings)
				.where(eq(schema.userSettings.id, settingsId))
				.get();

			expect(result).toBeUndefined();
		});
	});
});
