import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';

import * as schema from '#db/schema/index';

import { getTestDb, seedTestUser } from './helpers';

describe('passkey schema', () => {
	it('should create a passkey linked to a user', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);

		await db.insert(schema.passkey).values({
			aaguid: '00000000-0000-0000-0000-000000000000',
			backedUp: false,
			counter: 0,
			createdAt: new Date(),
			credentialID: `cred-${crypto.randomUUID()}`,
			deviceType: 'singleDevice',
			id: crypto.randomUUID(),
			name: 'My Passkey',
			publicKey: 'test-public-key',
			transports: 'internal',
			userId: testUser.id,
		});

		const passkeys = await db
			.select()
			.from(schema.passkey)
			.where(eq(schema.passkey.userId, testUser.id))
			.all();

		expect(passkeys).toHaveLength(1);
		expect(passkeys[0].name).toBe('My Passkey');
		expect(passkeys[0].deviceType).toBe('singleDevice');
	});

	it('should allow multiple passkeys per user', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);

		for (let i = 0; i < 3; i++) {
			await db.insert(schema.passkey).values({
				counter: 0,
				createdAt: new Date(),
				credentialID: `cred-${crypto.randomUUID()}`,
				deviceType: 'multiDevice',
				id: crypto.randomUUID(),
				name: `Passkey ${i}`,
				publicKey: `pk-${i}`,
				transports: 'usb',
				userId: testUser.id,
			});
		}

		const passkeys = await db
			.select()
			.from(schema.passkey)
			.where(eq(schema.passkey.userId, testUser.id))
			.all();

		expect(passkeys).toHaveLength(3);
	});

	it('should enforce unique credentialID', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);
		const credId = `cred-${crypto.randomUUID()}`;

		await db.insert(schema.passkey).values({
			counter: 0,
			createdAt: new Date(),
			credentialID: credId,
			deviceType: 'singleDevice',
			id: crypto.randomUUID(),
			publicKey: 'pk-1',
			userId: testUser.id,
		});

		await expect(
			db.insert(schema.passkey).values({
				counter: 0,
				createdAt: new Date(),
				credentialID: credId,
				deviceType: 'singleDevice',
				id: crypto.randomUUID(),
				publicKey: 'pk-2',
				userId: testUser.id,
			}),
		).rejects.toThrow();
	});

	it('should cascade delete passkeys when user is deleted', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);
		const passkeyId = crypto.randomUUID();

		await db.insert(schema.passkey).values({
			counter: 0,
			createdAt: new Date(),
			credentialID: `cred-${crypto.randomUUID()}`,
			deviceType: 'singleDevice',
			id: passkeyId,
			publicKey: 'pk',
			userId: testUser.id,
		});

		await db.delete(schema.user).where(eq(schema.user.id, testUser.id));

		const result = await db
			.select()
			.from(schema.passkey)
			.where(eq(schema.passkey.id, passkeyId))
			.get();

		expect(result).toBeUndefined();
	});

	it('should update passkey name', async () => {
		const db = getTestDb();
		const testUser = await seedTestUser(db);
		const passkeyId = crypto.randomUUID();

		await db.insert(schema.passkey).values({
			counter: 0,
			createdAt: new Date(),
			credentialID: `cred-${crypto.randomUUID()}`,
			deviceType: 'singleDevice',
			id: passkeyId,
			name: 'Old Name',
			publicKey: 'pk',
			userId: testUser.id,
		});

		await db
			.update(schema.passkey)
			.set({ name: 'New Name' })
			.where(eq(schema.passkey.id, passkeyId));

		const updated = await db
			.select()
			.from(schema.passkey)
			.where(eq(schema.passkey.id, passkeyId))
			.get();

		expect(updated?.name).toBe('New Name');
	});
});
