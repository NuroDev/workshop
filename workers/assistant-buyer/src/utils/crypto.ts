/**
 * AES-GCM envelope encryption for at-rest secrets in D1.
 *
 * Master key:
 *   32 random bytes, base64-encoded, held in the `ENCRYPTION_KEY` Workers Secret.
 *   Generate with: `openssl rand -base64 32`.
 *
 * Per-value IV:
 *   12 random bytes, generated fresh on every encrypt, stored alongside the
 *   ciphertext. IVs are base64-encoded for D1 storage. Never reuse an IV with
 *   the same key — this module does not allow the caller to pass an IV in.
 *
 * Payload format:
 *   { ciphertext, iv } — both base64. Include both when persisting; both are
 *   required to decrypt.
 */

const KEY_BYTES = 32;
const IV_BYTES = 12;

export interface EncryptedEnvelope {
	ciphertext: string;
	iv: string;
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
	const binary = atob(value);
	const buffer = new ArrayBuffer(binary.length);
	const bytes = new Uint8Array(buffer);
	for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary);
}

async function importMasterKey(rawKeyBase64: string): Promise<CryptoKey> {
	const raw = base64ToBytes(rawKeyBase64);
	if (raw.byteLength !== KEY_BYTES)
		throw new Error(
			`ENCRYPTION_KEY must decode to ${KEY_BYTES} bytes (got ${raw.byteLength}).`,
		);
	return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, [
		'encrypt',
		'decrypt',
	]);
}

export async function encrypt(
	plaintext: string,
	rawKeyBase64: string,
): Promise<EncryptedEnvelope> {
	const key = await importMasterKey(rawKeyBase64);
	const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(IV_BYTES)));
	const encoded = new TextEncoder().encode(plaintext);
	const cipher = await crypto.subtle.encrypt({ iv, name: 'AES-GCM' }, key, encoded);
	return {
		ciphertext: bytesToBase64(new Uint8Array(cipher)),
		iv: bytesToBase64(iv),
	};
}

export async function decrypt(
	envelope: EncryptedEnvelope,
	rawKeyBase64: string,
): Promise<string> {
	const key = await importMasterKey(rawKeyBase64);
	const iv = base64ToBytes(envelope.iv);
	const cipher = base64ToBytes(envelope.ciphertext);
	const plain = await crypto.subtle.decrypt({ iv, name: 'AES-GCM' }, key, cipher);
	return new TextDecoder().decode(plain);
}

/** Generates a fresh 32-byte master key, base64-encoded — use once at setup. */
export function generateMasterKey(): string {
	const buffer = new ArrayBuffer(KEY_BYTES);
	return bytesToBase64(crypto.getRandomValues(new Uint8Array(buffer)));
}

/** Returns last 4 digits of a card number after stripping spaces/dashes. */
export function cardLast4(cardNumber: string): string {
	const cleaned = cardNumber.replace(/[^0-9]/g, '');
	return cleaned.slice(-4);
}

/**
 * Best-effort brand detection from a BIN prefix. Used only for display.
 * Not a validator — the adapter-level checkout flow is the source of truth.
 */
export function detectCardBrand(cardNumber: string): string {
	const digits = cardNumber.replace(/[^0-9]/g, '');
	if (/^4/.test(digits)) return 'visa';
	if (/^(5[1-5]|2[2-7])/.test(digits)) return 'mastercard';
	if (/^3[47]/.test(digits)) return 'amex';
	if (/^6(011|5)/.test(digits)) return 'discover';
	return 'unknown';
}
