import { Result } from 'better-result';
import { DurableObject } from 'cloudflare:workers';
import {
	MAX_PLAYERS,
	MAZE_COLS,
	MAZE_ROWS,
	PLAYER_COLORS,
	ROOM_IDLE_TTL_MS,
	TICK_MS,
} from '~/game/constants';
import { generateMaze, mazeWallRects, pickSpawns } from '~/game/maze';
import type { WallRect } from '~/game/maze';
import { stepGame } from '~/game/physics';
import { createRng } from '~/game/rng';
import { createRoundState } from '~/game/state';
import type { RoundState } from '~/game/state';
import { ClientMessageSchema, PlayerNameSchema } from '~/shared/protocol';
import type {
	BulletSnapshot,
	Player,
	PlayerInput,
	RoomInfo,
	RoomState,
	ServerMessage,
	TankSnapshot,
} from '~/shared/protocol';

const META_KEY = 'meta';

interface RoomMeta {
	code: string;
	createdAt: number;
	nextPlayerId: number;
	players: Array<Player>;
	roundNumber: number;
}

interface SocketAttachment {
	playerId: string;
}

function jsonResponse(body: { error: string }, status: number): Response {
	return new Response(JSON.stringify(body), {
		headers: { 'Content-Type': 'application/json' },
		status,
	});
}

function generateSeed(): number {
	const bytes = crypto.getRandomValues(new Uint32Array(1));
	return bytes[0] ?? 0;
}

function snapshotTanks(round: RoundState): Array<TankSnapshot> {
	return Object.values(round.tanks).map((tank) => ({
		alive: tank.alive,
		heading: tank.heading,
		id: tank.id,
		x: tank.x,
		y: tank.y,
	}));
}

function snapshotBullets(round: RoundState): Array<BulletSnapshot> {
	return round.bullets.map((bullet) => ({ id: bullet.id, x: bullet.x, y: bullet.y }));
}

/**
 * One `TankRoom` Durable Object instance backs a single game room, addressed
 * by `env.TANK_ROOM.getByName(code)`. It terminates hibernatable WebSockets,
 * owns the roster/score roster, and runs the authoritative 20 Hz tick loop
 * for the active round.
 */
export class TankRoom extends DurableObject<Env> {
	private meta: RoomMeta | null = null;
	private round: RoundState | null = null;
	private roundSawInput = false;
	private walls: Array<WallRect> = [];
	private readonly inputs = new Map<string, PlayerInput>();
	private interval: ReturnType<typeof setInterval> | null = null;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);

		// No round is auto-started here: after a reconstruction (redeploy or
		// eviction) the room resumes in `lobby` and the next player input or
		// join starts a fresh round, so an idle room can't re-pin the DO.
		this.ctx.blockConcurrencyWhile(async () => {
			this.meta = (await this.loadRoomMeta()) ?? null;
			if (this.meta && typeof this.meta.roundNumber !== 'number') {
				this.meta.roundNumber = 0;
			}
		});
	}

	/**
	 * Creates the room if it does not already exist.
	 *
	 * @param code - The room code assigned by the router.
	 *
	 * @returns `false` if the room was already created (caller should retry a
	 * different code); `true` once the room is persisted.
	 */
	async create(code: string): Promise<boolean> {
		if (this.meta) return false;

		this.meta = {
			code,
			createdAt: Date.now(),
			nextPlayerId: 1,
			players: [],
			roundNumber: 0,
		};
		await this.persistRoomMeta();
		await this.ctx.storage.setAlarm(Date.now() + ROOM_IDLE_TTL_MS);
		return true;
	}

	/**
	 * @returns The room's public summary, or `null` if it was never created.
	 */
	async getInfo(): Promise<RoomInfo | null> {
		if (!this.meta) return null;
		return {
			phase: this.round?.phase ?? 'lobby',
			playerCount: this.meta.players.length,
			round: this.meta.roundNumber,
		};
	}

	override async fetch(request: Request): Promise<Response> {
		if (request.headers.get('Upgrade') !== 'websocket')
			return new Response('Expected WebSocket', { status: 426 });

		if (!this.meta) return jsonResponse({ error: 'room not found' }, 404);
		if (this.meta.players.length >= MAX_PLAYERS)
			return jsonResponse({ error: 'room full' }, 409);

		const url = new URL(request.url);
		const nameResult = PlayerNameSchema.safeParse(url.searchParams.get('name'));
		if (!nameResult.success) return jsonResponse({ error: 'invalid name' }, 400);

		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);

		const playerId = `p${this.meta.nextPlayerId}`;
		this.meta.nextPlayerId += 1;
		const color =
			PLAYER_COLORS[this.meta.players.length % PLAYER_COLORS.length] ?? '#ffffff';
		const player: Player = { color, id: playerId, name: nameResult.data, score: 0 };

		server.serializeAttachment({ playerId } satisfies SocketAttachment);
		this.meta.players.push(player);
		await this.persistRoomMeta();

		this.send(server, {
			playerId,
			room: this.buildRoomState(),
			type: 'welcome',
		});
		this.broadcast({ player, type: 'player-joined' }, server);

		if (this.meta.players.length >= 2 && !this.round) this.startRound();

		return new Response(null, { status: 101, webSocket: client });
	}

	override async webSocketMessage(
		ws: WebSocket,
		message: string | ArrayBuffer,
	): Promise<void> {
		if (typeof message !== 'string') return;

		let parsed: unknown;
		try {
			parsed = JSON.parse(message);
		} catch {
			return;
		}

		const result = ClientMessageSchema.safeParse(parsed);
		if (!result.success) return;

		const attachment = ws.deserializeAttachment() as SocketAttachment | null;
		if (!attachment) return;

		if (result.data.type === 'ping') {
			this.send(ws, { type: 'pong' });
			return;
		}

		this.inputs.set(attachment.playerId, result.data.input);
		this.roundSawInput = true;

		// Wake an idle lobby: rooms parked by the AFK gate (or resumed after a
		// DO reconstruction) start their next round on the first real input.
		if (!this.round && this.meta && this.meta.players.length >= 2) this.startRound();
	}

	// oxlint-disable-next-line max-params -- DO runtime hook has a fixed positional signature
	override async webSocketClose(
		ws: WebSocket,
		_code: number,
		_reason: string,
		_wasClean: boolean,
	): Promise<void> {
		await this.handleDisconnect(ws);
	}

	override async webSocketError(ws: WebSocket): Promise<void> {
		await this.handleDisconnect(ws);
	}

	override async alarm(): Promise<void> {
		if (this.ctx.getWebSockets().length === 0) {
			if (this.interval) {
				clearInterval(this.interval);
				this.interval = null;
			}
			this.round = null;
			await this.ctx.storage.deleteAll();
			this.meta = null;
			return;
		}

		await this.ctx.storage.setAlarm(Date.now() + ROOM_IDLE_TTL_MS);
	}

	private async handleDisconnect(ws: WebSocket): Promise<void> {
		ws.close();

		const attachment = ws.deserializeAttachment() as SocketAttachment | null;
		if (!attachment || !this.meta) return;

		const { playerId } = attachment;
		this.meta.players = this.meta.players.filter((player) => player.id !== playerId);
		this.inputs.delete(playerId);

		const tank = this.round?.tanks[playerId];
		if (tank) tank.alive = false;

		this.broadcast({ playerId, type: 'player-left' });

		if (this.ctx.getWebSockets().length === 0) {
			if (this.interval) {
				clearInterval(this.interval);
				this.interval = null;
			}
			this.round = null;
			await this.ctx.storage.deleteAll();
			await this.ctx.storage.deleteAlarm();
			this.meta = null;
			return;
		}

		await this.persistRoomMeta();
	}

	private startRound(): void {
		if (!this.meta || this.meta.players.length < 2) return;

		this.meta.roundNumber += 1;
		void this.persistRoomMeta();
		this.roundSawInput = false;
		const seed = generateSeed();
		const maze = generateMaze(seed, MAZE_COLS, MAZE_ROWS);
		this.walls = mazeWallRects(maze);

		const tankIds = this.meta.players.map((player) => player.id);
		const spawns = pickSpawns(maze, tankIds.length, createRng(seed + 1));

		this.round = createRoundState(maze, tankIds, spawns);
		this.inputs.clear();

		this.broadcast({
			maze,
			round: this.meta.roundNumber,
			tanks: snapshotTanks(this.round),
			type: 'round-start',
		});

		if (!this.interval) {
			this.interval = setInterval(() => {
				void this.advance();
			}, TICK_MS);
		}
	}

	private async advance(): Promise<void> {
		if (!this.round) return;

		const events = stepGame(this.round, this.inputs, this.walls);

		for (const event of events) {
			if (event.type === 'round-ended') await this.handleRoundEnded(event.winnerId);
			else if (event.type === 'intermission-finished')
				this.handleIntermissionFinished();
		}

		if (this.round && this.round.phase === 'playing') {
			this.broadcast({
				bullets: snapshotBullets(this.round),
				tanks: snapshotTanks(this.round),
				tick: this.round.tick,
				type: 'state',
			});
		}
	}

	private async handleRoundEnded(winnerId: string | null): Promise<void> {
		if (!this.meta) return;

		if (winnerId) {
			const winner = this.meta.players.find((player) => player.id === winnerId);
			if (winner) winner.score += 1;
		}

		await this.persistRoomMeta();

		this.broadcast({ scores: this.meta.players, type: 'round-end', winnerId });
	}

	private handleIntermissionFinished(): void {
		if (!this.meta) return;

		// Only auto-start the next round if someone actually played the last
		// one; an all-AFK room parks in `lobby` so the DO can hibernate, and
		// the next input or join wakes it (see webSocketMessage/fetch).
		if (this.meta.players.length >= 2 && this.roundSawInput) {
			this.startRound();
			return;
		}

		this.round = null;
		if (this.interval) {
			clearInterval(this.interval);
			this.interval = null;
		}
	}

	private buildRoomState(): RoomState {
		if (!this.meta) throw new Error('room not initialized');

		return {
			bullets: this.round ? snapshotBullets(this.round) : [],
			code: this.meta.code,
			maze: this.round?.maze ?? null,
			phase: this.round?.phase ?? 'lobby',
			players: this.meta.players,
			round: this.meta.roundNumber,
			tanks: this.round ? snapshotTanks(this.round) : [],
		};
	}

	private send(ws: WebSocket, message: ServerMessage): void {
		try {
			ws.send(JSON.stringify(message));
		} catch {
			// socket already closed; cleaned up by webSocketClose
		}
	}

	private broadcast(message: ServerMessage, exclude?: WebSocket): void {
		const payload = JSON.stringify(message);
		for (const socket of this.ctx.getWebSockets()) {
			if (socket === exclude) continue;
			try {
				socket.send(payload);
			} catch {
				// socket already closed; cleaned up by webSocketClose
			}
		}
	}

	private async loadRoomMeta(): Promise<RoomMeta | undefined> {
		const result = await Result.tryPromise(() =>
			this.ctx.storage.get<RoomMeta>(META_KEY),
		);
		if (result.isErr()) {
			console.error('[tank-trouble] failed to load room meta', result.error);
			return undefined;
		}
		return result.value;
	}

	private async persistRoomMeta(): Promise<void> {
		const meta = this.meta;
		if (!meta) return;
		const result = await Result.tryPromise(() =>
			this.ctx.storage.put(META_KEY, meta),
		);
		if (result.isErr()) {
			console.error('[tank-trouble] failed to persist room meta', result.error);
		}
	}
}
