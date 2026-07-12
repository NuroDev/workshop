import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';

import { app } from '../src/router';

const BASE = 'https://tank-trouble.workers.dev';

function get(path: string, headers?: Record<string, string>): Request {
	return new Request(`${BASE}${path}`, { headers, method: 'GET' });
}

async function createRoom(): Promise<string> {
	const response = await app.fetch(
		new Request(`${BASE}/api/rooms`, { method: 'POST' }),
		env,
	);
	expect(response.status).toBe(201);
	const body = (await response.json()) as { code: string };
	return body.code;
}

describe('POST /api/rooms', () => {
	it('creates a room and returns 201 with a schema-valid code', async () => {
		const response = await app.fetch(
			new Request(`${BASE}/api/rooms`, { method: 'POST' }),
			env,
		);
		expect(response.status).toBe(201);
		expect(response.headers.get('content-type')).toContain('application/json');
		const body = (await response.json()) as { code: string };
		expect(body.code).toMatch(/^[A-HJ-NP-Z2-9]{5}$/);
	});
});

describe('GET /api/rooms/:code', () => {
	it('returns lobby info for a freshly created room', async () => {
		const code = await createRoom();
		const response = await app.fetch(get(`/api/rooms/${code}`), env);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			phase: 'lobby',
			playerCount: 0,
			round: 0,
		});
	});

	it('returns 404 for a well-formed but unknown code', async () => {
		const response = await app.fetch(get('/api/rooms/UNKNW'), env);
		expect(response.status).toBe(404);
		expect(await response.json()).toMatchObject({ error: expect.any(String) });
	});

	it('returns 400 for a malformed code', async () => {
		const response = await app.fetch(get('/api/rooms/abc'), env);
		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({ error: expect.any(String) });
	});
});

describe('GET /api/rooms/:code/ws', () => {
	it('returns 426 without an Upgrade header', async () => {
		const code = await createRoom();
		const response = await app.fetch(get(`/api/rooms/${code}/ws?name=Ben`), env);
		expect(response.status).toBe(426);
	});

	it('returns 400 for an invalid (empty) player name', async () => {
		const code = await createRoom();
		const response = await app.fetch(
			get(`/api/rooms/${code}/ws?name=%20`, { Upgrade: 'websocket' }),
			env,
		);
		expect(response.status).toBe(400);
	});

	it('returns 400 for a malformed room code on the ws route', async () => {
		const response = await app.fetch(
			get('/api/rooms/abc/ws?name=Ben', { Upgrade: 'websocket' }),
			env,
		);
		expect(response.status).toBe(400);
	});
});
