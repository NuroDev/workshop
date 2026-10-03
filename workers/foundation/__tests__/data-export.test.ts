import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vite-plus/test';

import * as schema from '#db/schema/index';
import {
	buildExportZip,
	buildR2KeyForExport,
	gatherUserData,
	signDownloadToken,
	verifyDownloadToken,
} from '#lib/data-export';
import { ID_PREFIXES } from '#lib/id-prefixes';

import { getTestDb, seedTestUser } from './helpers';

const SECRET = 'test-secret-at-least-32-characters-long';

describe('signDownloadToken / verifyDownloadToken', () => {
	it('round-trips a valid token', async () => {
		const expiresAtMs = Date.now() + 60_000;
		const token = await signDownloadToken(
			SECRET,
			`${ID_PREFIXES.dataExport}_abc`,
			expiresAtMs,
		);

		const verified = await verifyDownloadToken(SECRET, token);
		expect(verified).not.toBeNull();
		expect(verified?.exportId).toBe('de_abc');
		expect(verified?.expiresAtMs).toBe(expiresAtMs);
	});

	it('rejects an expired token', async () => {
		const expiresAtMs = Date.now() - 1_000;
		const token = await signDownloadToken(
			SECRET,
			`${ID_PREFIXES.dataExport}_old`,
			expiresAtMs,
		);
		expect(await verifyDownloadToken(SECRET, token)).toBeNull();
	});

	it('rejects a tampered signature', async () => {
		const expiresAtMs = Date.now() + 60_000;
		const token = await signDownloadToken(
			SECRET,
			`${ID_PREFIXES.dataExport}_abc`,
			expiresAtMs,
		);
		const parts = token.split('.');
		const tampered = [...parts.slice(0, 3), `${parts[3].slice(0, -2)}xx`].join('.');
		expect(await verifyDownloadToken(SECRET, tampered)).toBeNull();
	});

	it('rejects a token signed with a different secret', async () => {
		const expiresAtMs = Date.now() + 60_000;
		const token = await signDownloadToken(
			SECRET,
			`${ID_PREFIXES.dataExport}_abc`,
			expiresAtMs,
		);
		expect(
			await verifyDownloadToken('wrong-secret-0000000000000000000000', token),
		).toBeNull();
	});

	it('rejects garbage input', async () => {
		expect(await verifyDownloadToken(SECRET, 'not-a-token')).toBeNull();
		expect(await verifyDownloadToken(SECRET, '')).toBeNull();
		expect(await verifyDownloadToken(SECRET, 'v2.aa.bb.cc')).toBeNull();
	});
});

describe('gatherUserData', () => {
	it('redacts session tokens, account tokens, 2FA secret, passkey public key', async () => {
		const database = { client: getTestDb(), schema };
		const testUser = await seedTestUser(database.client);
		const now = new Date();

		await database.client.insert(schema.session).values({
			createdAt: now,
			expiresAt: new Date(Date.now() + 86_400_000),
			id: crypto.randomUUID(),
			ipAddress: '127.0.0.1',
			token: 'super-secret-session-token',
			updatedAt: now,
			userAgent: 'test',
			userId: testUser.id,
		});

		await database.client.insert(schema.account).values({
			accessToken: 'should-be-redacted-access-token',
			accountId: 'acc123',
			createdAt: now,
			id: crypto.randomUUID(),
			idToken: 'should-be-redacted-id-token',
			password: 'should-be-redacted-hash',
			providerId: 'credential',
			refreshToken: 'should-be-redacted-refresh-token',
			updatedAt: now,
			userId: testUser.id,
		});

		await database.client.insert(schema.passkey).values({
			createdAt: now,
			credentialID: `cred-${testUser.id}`,
			deviceType: 'singleDevice',
			id: crypto.randomUUID(),
			publicKey: 'should-be-redacted-public-key',
			userId: testUser.id,
		});

		await database.client.insert(schema.twoFactor).values({
			backupCodes: 'should-be-redacted-backup-codes',
			id: crypto.randomUUID(),
			secret: 'should-be-redacted-2fa-secret',
			userId: testUser.id,
			verified: true,
		});

		const gathered = await gatherUserData(database, env.BLOB_ASSETS, testUser.id);

		const blob = JSON.stringify(gathered);
		expect(blob).not.toContain('should-be-redacted-access-token');
		expect(blob).not.toContain('should-be-redacted-refresh-token');
		expect(blob).not.toContain('should-be-redacted-id-token');
		expect(blob).not.toContain('should-be-redacted-hash');
		expect(blob).not.toContain('should-be-redacted-public-key');
		expect(blob).not.toContain('should-be-redacted-2fa-secret');
		expect(blob).not.toContain('should-be-redacted-backup-codes');
		expect(blob).not.toContain('super-secret-session-token');

		expect(gathered.sessions).toHaveLength(1);
		expect(gathered.accounts).toHaveLength(1);
		expect(gathered.passkeys).toHaveLength(1);
		expect(gathered.twoFactor.verified).toBe(true);
	});

	it('includes avatar R2 keys in the manifest', async () => {
		const database = { client: getTestDb(), schema };
		const testUser = await seedTestUser(database.client);

		await env.BLOB_ASSETS.put(`avatars/${testUser.id}/one.png`, 'fake-png-bytes');
		await env.BLOB_ASSETS.put(`avatars/${testUser.id}/two.png`, 'fake-png-bytes');

		const gathered = await gatherUserData(database, env.BLOB_ASSETS, testUser.id);

		expect(gathered.avatarKeys.length).toBe(2);
		expect(
			gathered.avatarKeys.every((key) => key.startsWith(`avatars/${testUser.id}/`)),
		).toBe(true);
	});
});

describe('buildExportZip', () => {
	it('produces a zip containing all expected files', async () => {
		const zipBytes = await buildExportZip(
			{
				accounts: [
					{
						providerId: 'credential',
					},
				],
				avatarKeys: ['avatars/u1/a.png'],
				passkeys: [],
				profile: {
					email: 'a@b.com',
					id: 'u1',
				},
				sessions: [],
				settings: {
					theme: 'dark',
				},
				twoFactor: {
					enabled: false,
					verified: false,
				},
			},
			new Map([['avatars/u1/a.png', new Uint8Array([1, 2, 3])]]),
			{
				exportId: 'de_test',
				generatedAt: new Date('2026-01-01T00:00:00Z'),
				userId: 'u1',
			},
		);

		const unzipped = unzipSync(zipBytes);
		const entries = Object.keys(unzipped).sort();

		expect(entries).toContain('profile.json');
		expect(entries).toContain('settings.json');
		expect(entries).toContain('sessions.json');
		expect(entries).toContain('accounts.json');
		expect(entries).toContain('passkeys.json');
		expect(entries).toContain('two-factor.json');
		expect(entries).toContain('manifest.json');
		expect(entries).toContain('README.txt');
		expect(entries).toContain('avatars/a.png');

		const profile = JSON.parse(new TextDecoder().decode(unzipped['profile.json']));
		expect(profile.email).toBe('a@b.com');

		expect(Array.from(unzipped['avatars/a.png'])).toEqual([1, 2, 3]);
	});
});

describe('download route / expiry behaviour', () => {
	it('verifyDownloadToken + DB lookup together rejects an R2 miss', async () => {
		// This replicates the download route's check order without spinning up a request.
		const database = { client: getTestDb(), schema };
		const testUser = await seedTestUser(database.client);
		const now = new Date();
		const expiresAt = new Date(now.getTime() + 60_000);
		const exportId = `${ID_PREFIXES.dataExport}_${crypto.randomUUID()}`;
		const r2Key = buildR2KeyForExport(testUser.id, exportId);
		const token = await signDownloadToken(SECRET, exportId, expiresAt.getTime());

		await database.client.insert(schema.dataExport).values({
			createdAt: now,
			downloadToken: token,
			expiresAt,
			id: exportId,
			r2Key,
			sizeBytes: 42,
			status: 'ready',
			userId: testUser.id,
		});

		// Token is valid, row is ready, but R2 has no object yet -> the route should 404.
		const verified = await verifyDownloadToken(SECRET, token);
		expect(verified).not.toBeNull();

		const [row] = await database.client
			.select()
			.from(schema.dataExport)
			.where(eq(schema.dataExport.downloadToken, token));
		expect(row?.status).toBe('ready');

		const object = await env.BLOB_ASSETS.get(r2Key);
		expect(object).toBeNull();
	});
});

describe('active-export uniqueness', () => {
	it('prevents a second pending export from being inserted for the same user', async () => {
		const database = { client: getTestDb(), schema };
		const testUser = await seedTestUser(database.client);
		const now = new Date();
		const expiresAt = new Date(now.getTime() + 7 * 86_400_000);

		await database.client.insert(schema.dataExport).values({
			createdAt: now,
			expiresAt,
			id: `${ID_PREFIXES.dataExport}_${crypto.randomUUID()}`,
			status: 'pending',
			userId: testUser.id,
		});

		await expect(
			database.client.insert(schema.dataExport).values({
				createdAt: now,
				expiresAt,
				id: `${ID_PREFIXES.dataExport}_${crypto.randomUUID()}`,
				status: 'pending',
				userId: testUser.id,
			}),
		).rejects.toThrow();
	});

	it('allows inserting a second export once the first is marked ready or expired', async () => {
		const database = { client: getTestDb(), schema };
		const testUser = await seedTestUser(database.client);
		const now = new Date();
		const expiresAt = new Date(now.getTime() + 7 * 86_400_000);
		const firstId = `${ID_PREFIXES.dataExport}_${crypto.randomUUID()}`;

		await database.client.insert(schema.dataExport).values({
			createdAt: now,
			expiresAt,
			id: firstId,
			status: 'pending',
			userId: testUser.id,
		});

		await database.client
			.update(schema.dataExport)
			.set({ status: 'ready' })
			.where(eq(schema.dataExport.id, firstId));

		await database.client.insert(schema.dataExport).values({
			createdAt: now,
			expiresAt,
			id: `${ID_PREFIXES.dataExport}_${crypto.randomUUID()}`,
			status: 'pending',
			userId: testUser.id,
		});
	});
});
