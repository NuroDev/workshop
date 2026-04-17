const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Generates a URL-safe random id (default 24 chars, ≈ 124 bits entropy).
 * Uses `crypto.getRandomValues` (available in Workers runtime).
 */
export function generateId(length = 24): string {
	const bytes = new Uint8Array(length);
	crypto.getRandomValues(bytes);

	let out = '';
	for (const byte of bytes) out += ALPHABET[byte % ALPHABET.length];
	return out;
}
