import { env, exports } from 'cloudflare:workers';

const INTERACTIONS_URL = 'https://cf-careers-forwarder.test/interactions';
const TIMESTAMP = '1700000000';

const RFC_8032_TEST_PRIVATE_KEY = `9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60`;

/**
 * Signs a body the way Discord does.
 */
export async function sign(body: string): Promise<string> {
	const key = await crypto.subtle.importKey(
		'jwk',
		{
			crv: 'Ed25519',
			d: hexToBase64Url(RFC_8032_TEST_PRIVATE_KEY),
			kty: 'OKP',
			x: hexToBase64Url(env.DISCORD_PUBLIC_KEY),
		},
		'Ed25519',
		false,
		['sign'],
	);
	const signature = await crypto.subtle.sign(
		'Ed25519',
		key,
		new TextEncoder().encode(TIMESTAMP + body),
	);
	return new Uint8Array(signature).toHex();
}

/**
 * Sends an interaction, signed as Discord signs it unless `signature` says otherwise.
 */
export async function sendInteraction(
	body: string,
	signature?: string,
): Promise<Response> {
	return sendRequest(body, {
		'X-Signature-Ed25519': signature ?? (await sign(body)),
		'X-Signature-Timestamp': TIMESTAMP,
	});
}

/**
 * Sends a body to the interactions endpoint with exactly these headers.
 */
export async function sendRequest(
	body: string,
	headers: Record<string, string> = {},
): Promise<Response> {
	return exports.default.fetch(INTERACTIONS_URL, {
		body,
		headers,
		method: 'POST',
	});
}

function hexToBase64Url(hex: string): string {
	return Uint8Array.fromHex(hex).toBase64({
		alphabet: 'base64url',
		omitPadding: true,
	});
}
