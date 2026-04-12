import { describe, expect, it } from 'vitest';

import { generateAuthToken, generateJwtSecret } from '~/lib/crypto';

/**
 * Note: secp256k1 keypair generation and bcrypt hashing use libraries
 * that don't resolve correctly in the Miniflare test environment.
 * Those are tested manually via `bun -e` (see CLAUDE.md).
 *
 * These tests cover the functions that use Node.js crypto directly.
 */
describe('crypto utilities', () => {
	it('should generate a base64url auth token', () => {
		const token = generateAuthToken();

		// base64url of 32 bytes = 43 chars
		expect(token.length).toBeGreaterThanOrEqual(42);
		expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
	});

	it('should generate unique auth tokens', () => {
		const t1 = generateAuthToken();
		const t2 = generateAuthToken();
		expect(t1).not.toBe(t2);
	});

	it('should generate a base64 JWT secret', () => {
		const secret = generateJwtSecret();

		// base64 of 32 bytes = 44 chars
		expect(secret.length).toBeGreaterThanOrEqual(42);
		expect(secret).toMatch(/^[A-Za-z0-9+/=]+$/);
	});

	it('should generate unique JWT secrets', () => {
		const s1 = generateJwtSecret();
		const s2 = generateJwtSecret();
		expect(s1).not.toBe(s2);
	});
});
