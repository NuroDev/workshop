import { Result } from 'better-result';

/**
 * Checks that Discord signed a request. The public key and the signature are hex.
 */
export async function verifySignature(options: {
	body: string;
	publicKey: string;
	signature: string;
	timestamp: string;
}): Promise<boolean> {
	const { body, publicKey, signature, timestamp } = options;

	const verified = await Result.tryPromise(async () => {
		const key = await crypto.subtle.importKey(
			'raw',
			Uint8Array.fromHex(publicKey),
			'Ed25519',
			false,
			['verify'],
		);
		return crypto.subtle.verify(
			'Ed25519',
			key,
			Uint8Array.fromHex(signature),
			new TextEncoder().encode(timestamp + body),
		);
	});

	return verified.unwrapOr(false);
}
