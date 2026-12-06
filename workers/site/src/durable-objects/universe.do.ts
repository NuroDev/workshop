import { DurableObject } from 'cloudflare:workers';

import type {
	HelloPayload,
	Meteor,
	MeteorWave,
	MeteorWavePayload,
} from '#/types/universe.ts';
import { UniverseOpCode } from '#/types/universe.ts';

const HEARTBEAT_INTERVAL = 30_000;
const WAVE_INTERVAL = 8_000;

function generateMeteorId(): string {
	return Math.random().toString(36).slice(2, 10);
}

function generateWave(): MeteorWave {
	const count = Math.floor(Math.random() * 8) + 8; // 8 to 15 meteors
	const meteors: Array<Meteor> = [];

	for (let i = 0; i < count; i++) {
		meteors.push({
			animationDelay: Math.random() * 0.6 + 0.2,
			animationDuration: Math.random() * 5 + 1,
			id: generateMeteorId(),
			left: Math.random(),
			top: Math.floor(Math.random() * 400) * -1,
		});
	}

	return {
		meteors,
		timestamp: Date.now(),
	};
}

/**
 * Durable Object that broadcasts periodic meteor waves to connected WebSocket clients
 */
export class Universe extends DurableObject<Env> {
	private lastWave: MeteorWave | null = null;

	override async fetch(request: Request): Promise<Response> {
		const upgradeHeader = request.headers.get('Upgrade');
		if (upgradeHeader !== 'websocket')
			return new Response('Expected WebSocket', {
				status: 426,
			});

		const { 0: client, 1: server } = new WebSocketPair();

		this.ctx.acceptWebSocket(server);

		const isFirstConnection = this.ctx.getWebSockets().length === 1;

		if (!this.lastWave) {
			this.lastWave = generateWave();
		}

		server.send(
			JSON.stringify({
				d: {
					heartbeatInterval: HEARTBEAT_INTERVAL,
					wave: this.lastWave,
				},
				op: UniverseOpCode.Hello,
			} satisfies HelloPayload),
		);

		if (isFirstConnection) {
			await this.ctx.storage.setAlarm(Date.now() + WAVE_INTERVAL);
		}

		return new Response(null, {
			status: 101,
			webSocket: client,
		});
	}

	override async alarm(): Promise<void> {
		const sockets = this.ctx.getWebSockets();
		if (sockets.length === 0) return;

		const wave = generateWave();
		this.lastWave = wave;

		const message = JSON.stringify({
			d: wave,
			op: UniverseOpCode.MeteorWave,
		} satisfies MeteorWavePayload);

		for (const socket of sockets) {
			try {
				socket.send(message);
			} catch {
				// Socket already closed, will be cleaned up by `webSocketClose`
			}
		}

		await this.ctx.storage.setAlarm(Date.now() + WAVE_INTERVAL);
	}

	// oxlint-disable-next-line max-params -- DO runtime hook has a fixed positional signature
	override async webSocketClose(
		ws: WebSocket,
		_code: number,
		_reason: string,
		_wasClean: boolean,
	): Promise<void> {
		ws.close();

		if (this.ctx.getWebSockets().length === 0) {
			await this.ctx.storage.deleteAlarm();
		}
	}

	override async webSocketError(ws: WebSocket): Promise<void> {
		ws.close();

		if (this.ctx.getWebSockets().length === 0) {
			await this.ctx.storage.deleteAlarm();
		}
	}

	override async webSocketMessage(
		_ws: WebSocket,
		_message: string | ArrayBuffer,
	): Promise<void> {
		// Heartbeat messages require no response. They only keep the connection alive
	}
}
