import { randomBytes } from 'node:crypto';

import { Secp256k1Keypair } from '@atproto/crypto';
import bcrypt from 'bcryptjs';

interface SigningKeypair {
	/** Hex-encoded private key (64 chars, 32 bytes) */
	privateKey: string;
	/** Multibase-encoded public key (without `did:key:` prefix) */
	publicKey: string;
}

/**
 * Generate a secp256k1 signing keypair for an AT Protocol PDS.
 * Matches the format expected by `@getcirrus/pds`.
 */
export async function generateSigningKeypair(): Promise<SigningKeypair> {
	const keypair = await Secp256k1Keypair.create({ exportable: true });
	return {
		privateKey: Buffer.from(await keypair.export()).toString('hex'),
		publicKey: keypair.did().replace('did:key:', ''),
	};
}

/**
 * Generate a random auth token (base64url, 32 bytes).
 */
export function generateAuthToken(): string {
	return randomBytes(32).toString('base64url');
}

/**
 * Generate a random JWT secret (base64, 32 bytes).
 */
export function generateJwtSecret(): string {
	return randomBytes(32).toString('base64');
}

/**
 * Hash a password using bcrypt with 10 salt rounds.
 * Matches the format expected by `@getcirrus/pds`.
 */
export async function hashPassword(password: string): Promise<string> {
	return bcrypt.hash(password, 10);
}
