import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it } from 'vitest';

import { generateRoomCode } from '../src/lib/room-code';
import type { ServerMessage } from '../src/shared/protocol';

const openSockets: Array<WebSocket> = [];

afterEach(() => {
	for (const ws of openSockets.splice(0)) {
		try {
			ws.close();
		} catch {
			// already closed
		}
	}
});

interface TrackedSocket {
	messages: Array<ServerMessage>;
	waitFor: (
		predicate: (m: ServerMessage) => boolean,
		ms?: number,
	) => Promise<ServerMessage>;
	ws: WebSocket;
}

async function createRoom(): Promise<string> {
	const code = generateRoomCode();
	const created = await env.TANK_ROOM.getByName(code).create(code);
	expect(created).toBe(true);
	return code;
}

async function rawJoin(code: string, name: string): Promise<Response> {
	const stub = env.TANK_ROOM.getByName(code);
	return stub.fetch(
		new Request(
			`https://tank-trouble.workers.dev/api/rooms/${code}/ws?name=${name}`,
			{
				headers: { Upgrade: 'websocket' },
			},
		),
	);
}

async function join(code: string, name: string): Promise<TrackedSocket> {
	const response = await rawJoin(code, name);
	expect(response.status).toBe(101);
	const ws = response.webSocket;
	if (!ws) throw new Error('expected a WebSocket on the 101 response');
	ws.accept();
	openSockets.push(ws);

	const messages: Array<ServerMessage> = [];
	const waiters: Array<{
		predicate: (m: ServerMessage) => boolean;
		resolve: (m: ServerMessage) => void;
	}> = [];

	ws.addEventListener('message', (event) => {
		const data = typeof event.data === 'string' ? event.data : '';
		const parsed = JSON.parse(data) as ServerMessage;
		messages.push(parsed);
		for (let i = waiters.length - 1; i >= 0; i--) {
			const waiter = waiters[i];
			if (waiter && waiter.predicate(parsed)) {
				waiter.resolve(parsed);
				waiters.splice(i, 1);
			}
		}
	});

	function waitFor(
		predicate: (m: ServerMessage) => boolean,
		ms = 5000,
	): Promise<ServerMessage> {
		const existing = messages.find(predicate);
		if (existing) return Promise.resolve(existing);
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				reject(new Error('timed out waiting for message'));
			}, ms);
			waiters.push({
				predicate,
				resolve: (m) => {
					clearTimeout(timer);
					resolve(m);
				},
			});
		});
	}

	return { messages, waitFor, ws };
}

describe('TankRoom join lifecycle', () => {
	it('sends welcome with a playerId, lobby phase, and a roster of one', async () => {
		const code = await createRoom();
		const player = await join(code, 'Ben');
		const welcome = await player.waitFor((m) => m.type === 'welcome');
		if (welcome.type !== 'welcome') throw new Error('unreachable');
		expect(welcome.playerId).toBe('p1');
		expect(welcome.room.phase).toBe('lobby');
		expect(welcome.room.players).toHaveLength(1);
		expect(welcome.room.code).toBe(code);
	});

	it('returns 404 when joining a room that was never created', async () => {
		const code = generateRoomCode();
		const response = await rawJoin(code, 'Ghost');
		expect(response.status).toBe(404);
	});

	it('rejects a fifth concurrent join with 409', async () => {
		const code = await createRoom();
		await join(code, 'A');
		await join(code, 'B');
		await join(code, 'C');
		await join(code, 'D');
		const fifth = await rawJoin(code, 'E');
		expect(fifth.status).toBe(409);
	});

	it('broadcasts player-joined and starts a round on the second join', async () => {
		const code = await createRoom();
		const first = await join(code, 'One');
		await first.waitFor((m) => m.type === 'welcome');

		const second = await join(code, 'Two');
		const joined = await first.waitFor((m) => m.type === 'player-joined');
		if (joined.type !== 'player-joined') throw new Error('unreachable');
		expect(joined.player.name).toBe('Two');

		// Both clients see round-start, then live state after the countdown.
		await first.waitFor((m) => m.type === 'round-start', 10000);
		await second.waitFor((m) => m.type === 'round-start', 10000);
		const state = await first.waitFor((m) => m.type === 'state', 12000);
		expect(state.type).toBe('state');
	}, 20000);

	it('drops malformed and schema-invalid messages but keeps answering pings', async () => {
		const code = await createRoom();
		const player = await join(code, 'Solo');
		await player.waitFor((m) => m.type === 'welcome');

		player.ws.send('this is not json');
		player.ws.send(JSON.stringify({ type: 'nonsense' }));
		player.ws.send(JSON.stringify({ type: 'input' })); // missing input field
		player.ws.send(JSON.stringify({ type: 'ping' }));

		const pong = await player.waitFor((m) => m.type === 'pong');
		expect(pong.type).toBe('pong');
	});

	it('broadcasts player-left to the remaining client on disconnect', async () => {
		const code = await createRoom();
		const first = await join(code, 'Stayer');
		await first.waitFor((m) => m.type === 'welcome');
		const second = await join(code, 'Leaver');
		await second.waitFor((m) => m.type === 'welcome');
		await first.waitFor((m) => m.type === 'player-joined');

		second.ws.close();

		const left = await first.waitFor((m) => m.type === 'player-left', 10000);
		expect(left.type).toBe('player-left');
	}, 15000);
});
