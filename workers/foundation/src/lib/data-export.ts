import { eq } from 'drizzle-orm';
import { zip } from 'fflate';

import type { db as DbClient } from '#db/index';
import * as schema from '#db/schema/index';

export const EXPORT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // 7 Days
export const EXPORT_RATE_LIMIT_MS = 24 * 60 * 60 * 1000; // 24 hours
export const EXPORT_SCHEMA_VERSION = 1;

/**
 * Fields intentionally stripped from the export because they are either
 * secrets (password hashes, 2FA shared secret, OAuth tokens) or auth-plumbing
 * material that a user re-importing their data elsewhere has no business with
 * (passkey public key + counter, verification tokens).
 */
export interface GatheredUserData {
	accounts: Array<Record<string, unknown>>;
	avatarKeys: Array<string>;
	passkeys: Array<Record<string, unknown>>;
	profile: Record<string, unknown> | null;
	sessions: Array<Record<string, unknown>>;
	settings: Record<string, unknown> | null;
	twoFactor: {
		enabled: boolean;
		verified: boolean;
	};
}

interface R2ListBucket {
	list: (options: { prefix: string }) => Promise<{
		objects: Array<{ key: string }>;
	}>;
}

/**
 * Collect every piece of GDPR-portable data the app holds about the given user.
 *
 * Uses explicit column selection — never a bare `select()` — so that a future
 * schema change adding a sensitive column cannot accidentally leak into an export.
 *
 * @param database - Drizzle client used to read the user's rows from D1.
 * @param bucket - R2 bucket used to list avatar object keys under `avatars/{userId}/`.
 * @param userId - ID of the user whose data is being exported.
 *
 * @returns Sanitised snapshot of the user's portable data, ready to be zipped.
 */
export async function gatherUserData(
	database: typeof DbClient,
	bucket: R2ListBucket,
	userId: string,
): Promise<GatheredUserData> {
	const [
		profileRows,
		settingsRows,
		sessionRows,
		accountRows,
		passkeyRows,
		twoFactorRows,
		avatarList,
	] = await Promise.all([
		database.client
			.select({
				createdAt: schema.user.createdAt,
				email: schema.user.email,
				emailVerified: schema.user.emailVerified,
				id: schema.user.id,
				image: schema.user.image,
				name: schema.user.name,
				twoFactorEnabled: schema.user.twoFactorEnabled,
				updatedAt: schema.user.updatedAt,
			})
			.from(schema.user)
			.where(eq(schema.user.id, userId)),
		database.client
			.select({
				accentColor: schema.userSettings.accentColor,
				createdAt: schema.userSettings.createdAt,
				id: schema.userSettings.id,
				theme: schema.userSettings.theme,
				updatedAt: schema.userSettings.updatedAt,
			})
			.from(schema.userSettings)
			.where(eq(schema.userSettings.userId, userId)),
		database.client
			.select({
				createdAt: schema.session.createdAt,
				expiresAt: schema.session.expiresAt,
				id: schema.session.id,
				ipAddress: schema.session.ipAddress,
				updatedAt: schema.session.updatedAt,
				userAgent: schema.session.userAgent,
			})
			.from(schema.session)
			.where(eq(schema.session.userId, userId)),
		database.client
			.select({
				accessTokenExpiresAt: schema.account.accessTokenExpiresAt,
				accountId: schema.account.accountId,
				createdAt: schema.account.createdAt,
				id: schema.account.id,
				providerId: schema.account.providerId,
				refreshTokenExpiresAt: schema.account.refreshTokenExpiresAt,
				scope: schema.account.scope,
				updatedAt: schema.account.updatedAt,
			})
			.from(schema.account)
			.where(eq(schema.account.userId, userId)),
		database.client
			.select({
				aaguid: schema.passkey.aaguid,
				backedUp: schema.passkey.backedUp,
				createdAt: schema.passkey.createdAt,
				credentialID: schema.passkey.credentialID,
				deviceType: schema.passkey.deviceType,
				id: schema.passkey.id,
				name: schema.passkey.name,
				transports: schema.passkey.transports,
			})
			.from(schema.passkey)
			.where(eq(schema.passkey.userId, userId)),
		database.client
			.select({ verified: schema.twoFactor.verified })
			.from(schema.twoFactor)
			.where(eq(schema.twoFactor.userId, userId)),
		bucket.list({ prefix: `avatars/${userId}/` }),
	]);

	return {
		accounts: accountRows,
		avatarKeys: avatarList.objects.map((object) => object.key),
		passkeys: passkeyRows,
		profile: profileRows[0] ?? null,
		sessions: sessionRows,
		settings: settingsRows[0] ?? null,
		twoFactor: {
			enabled: Boolean(profileRows[0]?.twoFactorEnabled),
			verified: Boolean(twoFactorRows[0]?.verified),
		},
	};
}

export interface ManifestEntry {
	description: string;
	path: string;
}

const MANIFEST_ENTRIES = [
	{
		description: 'Core profile row from the `user` table.',
		path: 'profile.json',
	},
	{
		description: 'Theme + accent colour preferences from `user_settings`.',
		path: 'settings.json',
	},
	{
		description: 'Active sessions (session tokens redacted).',
		path: 'sessions.json',
	},
	{
		description:
			'Linked OAuth / credential accounts. Access, refresh, id tokens and password hashes are redacted.',
		path: 'accounts.json',
	},
	{
		description:
			'Registered passkeys. Public key material and signature counter are redacted.',
		path: 'passkeys.json',
	},
	{
		description:
			'Two-factor status only (shared secret and backup codes are never exported).',
		path: 'two-factor.json',
	},
	{
		description: 'All uploaded avatar images.',
		path: 'avatars/',
	},
] as const satisfies Array<ManifestEntry>;

/**
 * Build the export zip entirely in memory.
 *
 * We use fflate's async `zip` with compression level 0 — most of the payload
 * is JSON (tiny) or already-compressed image bytes (avatars), so deflate just
 * burns CPU for marginal savings.
 *
 * @param data - Gathered user data to serialise into the zip's JSON entries.
 * @param avatarBytes - Map of R2 avatar object key → raw bytes, keyed to `data.avatarKeys`.
 * @param meta - Export identity stamped into the zip's `manifest.json`.
 * @returns The fully-formed zip archive as a single `Uint8Array`.
 */
export async function buildExportZip(
	data: GatheredUserData,
	avatarBytes: Map<string, Uint8Array>,
	meta: { exportId: string; generatedAt: Date; userId: string },
): Promise<Uint8Array> {
	const encoder = new TextEncoder();
	const files = new Map<string, [Uint8Array, { level: 0 }]>();

	function addJson(path: string, value: unknown): void {
		files.set(path, [
			encoder.encode(`${JSON.stringify(value, null, 2)}\n`),
			{ level: 0 },
		]);
	}

	addJson('profile.json', data.profile);
	addJson('settings.json', data.settings);
	addJson('sessions.json', data.sessions);
	addJson('accounts.json', data.accounts);
	addJson('passkeys.json', data.passkeys);
	addJson('two-factor.json', data.twoFactor);

	for (const key of data.avatarKeys) {
		const bytes = avatarBytes.get(key);
		if (!bytes) continue;
		const filename = key.split('/').pop() ?? key;
		files.set(`avatars/${filename}`, [bytes, { level: 0 }]);
	}

	addJson('manifest.json', {
		exportId: meta.exportId,
		files: MANIFEST_ENTRIES,
		generatedAt: meta.generatedAt.toISOString(),
		retentionDays: EXPORT_RETENTION_MS / (24 * 60 * 60 * 1000),
		schemaVersion: EXPORT_SCHEMA_VERSION,
		userId: meta.userId,
	});

	files.set('README.txt', [
		encoder.encode(buildReadme(meta.generatedAt)),
		{ level: 0 },
	]);

	return new Promise<Uint8Array>((resolve, reject) => {
		zip(Object.fromEntries(files), { level: 0 }, (err, out) => {
			if (err) return reject(err);
			resolve(out);
		});
	});
}

function buildReadme(generatedAt: Date): string {
	const contents = MANIFEST_ENTRIES.map(
		(entry) => `  - ${entry.path} — ${entry.description}`,
	).join('\n');

	return `Your Foundation data export
==========================

Generated: ${generatedAt.toISOString()}
Retention: this download link expires 7 days after the export was generated.

Contents:
${contents}

Redacted (intentionally not included):
  - Password hashes
  - OAuth access, refresh, and ID tokens
  - Two-factor shared secret and backup codes
  - Passkey public key material and signature counter
  - Email verification tokens

If you believe a field that should be portable is missing, please reply to
the email that delivered this archive.
`;
}

// ──────────────────────────────────────────
// Signed download tokens
// ──────────────────────────────────────────

const TOKEN_VERSION = 'v1';

function toBase64Url(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function fromBase64Url(input: string): Uint8Array {
	const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
	const binary = atob(input.replaceAll('-', '+').replaceAll('_', '/') + pad);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
	return crypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(secret),
		{ hash: 'SHA-256', name: 'HMAC' },
		false,
		['sign', 'verify'],
	);
}

/**
 * Produce a self-describing download token. Format:
 *
 *   v1.<base64url(exportId)>.<base64url(expiresAtMs)>.<base64url(HMAC-SHA256(secret, payload))>
 *
 * Storing the whole string in `data_export.download_token` lets the download
 * route look up by the unique index. The HMAC is re-verified before streaming,
 * so a forged or tampered token can't ride on a lucky DB match.
 *
 * @param secret - Server-side signing secret; must match the one used for verification.
 * @param exportId - ID of the export row this token authorises.
 * @param expiresAtMs - Absolute expiry as a Unix epoch in milliseconds.
 * @returns The fully-formed `v1.<...>` token string.
 */
export async function signDownloadToken(
	secret: string,
	exportId: string,
	expiresAtMs: number,
): Promise<string> {
	const payload = `${exportId}.${expiresAtMs}`;
	const key = await hmacKey(secret);
	const signature = await crypto.subtle.sign(
		'HMAC',
		key,
		new TextEncoder().encode(payload),
	);

	const parts = [
		TOKEN_VERSION,
		toBase64Url(new TextEncoder().encode(exportId)),
		toBase64Url(new TextEncoder().encode(String(expiresAtMs))),
		toBase64Url(new Uint8Array(signature)),
	] satisfies Array<string>;

	return parts.join('.');
}

export interface VerifiedToken {
	exportId: string;
	expiresAtMs: number;
}

/**
 * Verify a token's HMAC and expiry. Returns the decoded claim on success,
 * or `null` on any parse / signature / expiry failure. Constant-time compare
 * via `crypto.subtle.verify`.
 *
 * @param secret - Signing secret; must match the one passed to `signDownloadToken`.
 * @param token - The full `v1.<...>` token string to verify.
 * @param now - Current time in ms used for the expiry check; defaults to `Date.now()` — override in tests.
 * @returns The decoded `{ exportId, expiresAtMs }` claim, or `null` if the token is invalid or expired.
 */
export async function verifyDownloadToken(
	secret: string,
	token: string,
	now: number = Date.now(),
): Promise<VerifiedToken | null> {
	const parts = token.split('.');
	if (parts.length !== 4) return null;
	if (parts[0] !== TOKEN_VERSION) return null;

	let exportId: string;
	let expiresAtMs: number;
	let signature: Uint8Array;
	try {
		exportId = new TextDecoder().decode(fromBase64Url(parts[1]));
		expiresAtMs = Number.parseInt(
			new TextDecoder().decode(fromBase64Url(parts[2])),
			10,
		);
		signature = fromBase64Url(parts[3]);
	} catch {
		return null;
	}
	if (!Number.isFinite(expiresAtMs)) return null;
	if (expiresAtMs < now) return null;

	const payload = `${exportId}.${expiresAtMs}`;
	const key = await hmacKey(secret);
	const ok = await crypto.subtle.verify(
		'HMAC',
		key,
		signature as BufferSource,
		new TextEncoder().encode(payload),
	);
	if (!ok) return null;

	return {
		expiresAtMs,
		exportId,
	};
}

/**
 * Builds the R2 object key under which a user's export zip is stored.
 *
 * @param userId - The ID of the user who owns the export.
 * @param exportId - The unique ID of the export.
 *
 * @returns The R2 object key, in the form `exports/{userId}/{exportId}.zip`.
 */
export function buildR2KeyForExport(userId: string, exportId: string): string {
	return `exports/${userId}/${exportId}.zip`;
}
