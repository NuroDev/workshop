/**
 * Decodes a hex string (Discord sends the public key and signature as hex) into
 * bytes.
 *
 * Returns `null` on malformed input rather than throwing.
 */
function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
	if (hex.length % 2 !== 0) return null;

	const bytes = new Uint8Array(hex.length / 2);
	for (let i = 0; i < bytes.length; i++) {
		const byte = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
		if (Number.isNaN(byte)) return null;
		bytes[i] = byte;
	}

	return bytes;
}

interface VerifyDiscordSignatureParams {
	/** The raw, unparsed request body. */
	body: string;
	/** The application public key, hex-encoded. */
	publicKey: string;
	/** The `X-Signature-Ed25519` header, hex-encoded. */
	signature: string;
	/** The `X-Signature-Timestamp` header. */
	timestamp: string;
}

/**
 * Verifies a Discord interaction request signature using Ed25519 (supported
 * natively by the Workers WebCrypto runtime, so no library is needed).
 *
 * Discord signs `timestamp + rawBody` with its private key; we verify against
 * the application's public key. Any failure (bad hex, wrong signature, runtime
 * error) returns `false`.
 *
 * @param params - The public key, signature, timestamp, and raw body.
 *
 * @returns `true` only when the signature is valid.
 */
export async function verifyDiscordSignature({
	body,
	publicKey,
	signature,
	timestamp,
}: VerifyDiscordSignatureParams): Promise<boolean> {
	const keyBytes = hexToBytes(publicKey);
	const signatureBytes = hexToBytes(signature);
	if (!keyBytes || !signatureBytes) return false;

	try {
		const key = await crypto.subtle.importKey(
			'raw',
			keyBytes,
			{ name: 'Ed25519' },
			false,
			['verify'],
		);
		const message = new TextEncoder().encode(timestamp + body);
		return await crypto.subtle.verify('Ed25519', key, signatureBytes, message);
	} catch {
		return false;
	}
}
