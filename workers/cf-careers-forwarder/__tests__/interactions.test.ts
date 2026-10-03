import { env } from 'cloudflare:workers';
import { beforeAll, beforeEach, describe, expect, it } from 'vite-plus/test';

import { IGNORED_KEY } from '../src/lib/state';
import { app } from '../src/router';

function bytesToHex(bytes: Uint8Array): string {
	return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

let keyPair: CryptoKeyPair;
let testEnv: Env;

async function signedRequest(
	payload: unknown,
	timestamp = '1700000000',
): Promise<Request> {
	const body = JSON.stringify(payload);
	const signature = await crypto.subtle.sign(
		'Ed25519',
		keyPair.privateKey,
		new TextEncoder().encode(timestamp + body),
	);
	return new Request('https://cf-careers-forwarder.workers.dev/interactions', {
		body,
		headers: {
			'Content-Type': 'application/json',
			'X-Signature-Ed25519': bytesToHex(new Uint8Array(signature)),
			'X-Signature-Timestamp': timestamp,
		},
		method: 'POST',
	});
}

beforeAll(async () => {
	keyPair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
		'sign',
		'verify',
	])) as CryptoKeyPair;
	const raw = await crypto.subtle.exportKey('raw', keyPair.publicKey);
	// The generated `Env` types vars as their `""` literal — cast to override.
	testEnv = { ...env, DISCORD_PUBLIC_KEY: bytesToHex(new Uint8Array(raw)) } as Env;
});

beforeEach(async () => {
	await env.CAREERS_STATE.delete(IGNORED_KEY);
});

describe('POST /interactions', () => {
	it('rejects an unsigned request with 401', async () => {
		const response = await app.fetch(
			new Request('https://cf-careers-forwarder.workers.dev/interactions', {
				body: JSON.stringify({
					type: 1,
				}),
				method: 'POST',
			}),
			testEnv,
		);
		expect(response.status).toBe(401);
		expect(response.headers.get('content-type')).toContain('application/json');
		expect(await response.json()).toMatchObject({ error: expect.any(String) });
	});

	it('answers a PING with a PONG', async () => {
		const response = await app.fetch(await signedRequest({ type: 1 }), testEnv);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ type: 1 });
	});

	it('records an ignore and returns an UPDATE_MESSAGE response', async () => {
		const response = await app.fetch(
			await signedRequest({
				data: { custom_id: 'ignore:1001' },
				message: { embeds: [{ title: 'Litigation Counsel' }] },
				type: 3,
			}),
			testEnv,
		);

		expect(response.status).toBe(200);
		const body = (await response.json()) as { type: number };
		expect(body.type).toBe(7);

		const ignored = await env.CAREERS_STATE.get(IGNORED_KEY, 'json');
		expect(ignored).toEqual(['1001']);
	});
});
