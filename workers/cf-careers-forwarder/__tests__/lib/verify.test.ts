import { beforeAll, describe, expect, it } from 'vite-plus/test';

import { verifyDiscordSignature } from '../../src/lib/verify';

function bytesToHex(bytes: Uint8Array): string {
	return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

let keyPair: CryptoKeyPair;
let publicKeyHex: string;

async function sign(message: string): Promise<string> {
	const signature = await crypto.subtle.sign(
		'Ed25519',
		keyPair.privateKey,
		new TextEncoder().encode(message),
	);
	return bytesToHex(new Uint8Array(signature));
}

beforeAll(async () => {
	keyPair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
		'sign',
		'verify',
	])) as CryptoKeyPair;
	const raw = await crypto.subtle.exportKey('raw', keyPair.publicKey);
	publicKeyHex = bytesToHex(new Uint8Array(raw));
});

describe('verifyDiscordSignature', () => {
	const timestamp = '1700000000';
	const body = '{"type":1}';

	it('accepts a correctly signed request', async () => {
		const signature = await sign(timestamp + body);
		expect(
			await verifyDiscordSignature({
				body,
				publicKey: publicKeyHex,
				signature,
				timestamp,
			}),
		).toBe(true);
	});

	it('rejects a tampered body', async () => {
		const signature = await sign(timestamp + body);
		expect(
			await verifyDiscordSignature({
				body: '{"type":2}',
				publicKey: publicKeyHex,
				signature,
				timestamp,
			}),
		).toBe(false);
	});

	it('rejects a malformed signature', async () => {
		expect(
			await verifyDiscordSignature({
				body,
				publicKey: publicKeyHex,
				signature: 'not-hex',
				timestamp,
			}),
		).toBe(false);
	});
});
