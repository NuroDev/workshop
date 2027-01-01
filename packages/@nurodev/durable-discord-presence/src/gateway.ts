import { DurableKV, defineKeys } from '@nurodev/workers-utils/durable-kv';
import { Result } from 'better-result';
import type {
	GatewayIdentifyProperties,
	GatewaySendPayload,
} from 'discord-api-types/v10';
import { DurabilityAlarms } from 'durability';
import type { DurableAlarmInfo } from 'durability';

import {
	RawGatewayPayloadSchema,
	readGatewayEnvelope,
} from '#/schemas/discord.schema.ts';
import type { GatewayDispatch } from '#/schemas/discord.schema.ts';
import { GatewayRecordSchema } from '#/schemas/gateway.schema.ts';
import type { GatewayRecord } from '#/schemas/gateway.schema.ts';
import {
	GatewayCloseCodes,
	GatewayDispatchEvents,
	GatewayIntentBits,
	GatewayOpcodes,
} from '#/utils/discord-enums.ts';
import { getGatewayUrl } from '#/utils/gateway-url.ts';
import { panicOnStorageError } from '#/utils/storage.ts';

export type { GatewayDispatch } from '#/schemas/discord.schema.ts';

const ALARM_CHANNEL = 'durable-discord-presence:gateway';

const KEYS = defineKeys({
	gateway: {
		key: 'durable-discord-presence:gateway',
		schema: GatewayRecordSchema,
	},
});

const BACKOFF_BASE_MS = 1_000;
const BACKOFF_CAP_MS = 60_000;
const CONNECT_TIMEOUT_MS = 30_000;
const FATAL_RETRY_DELAY_MS = 3_600_000;
const INVALID_SESSION_MIN_DELAY_MS = 1_000;
const INVALID_SESSION_MAX_DELAY_MS = 5_000;

const MAX_RESUME_FAILURES = 3;

// Closing with 1000 or 1001 ends the Discord session, so a close that means to resume uses
// a code from the private range.
const RESUMABLE_CLOSE_CODE = 4_000;

const EMPTY_RECORD = {
	failures: 0,
	lastClose: null,
	retryAt: null,
	session: null,
} as const satisfies GatewayRecord;

const GATEWAY_INTENTS =
	GatewayIntentBits.Guilds |
	GatewayIntentBits.GuildMembers |
	GatewayIntentBits.GuildPresences;

const IDENTIFY_PROPERTIES = {
	browser: 'cf-durable-object',
	device: 'cf-durable-object',
	os: 'linux',
} satisfies GatewayIdentifyProperties;

// Discord will not accept the same identify after these, so retrying soon would only spend
// the identify limit.
const FATAL_CLOSE_CODES: ReadonlySet<number> = new Set([
	GatewayCloseCodes.AuthenticationFailed,
	GatewayCloseCodes.DisallowedIntents,
	GatewayCloseCodes.InvalidAPIVersion,
	GatewayCloseCodes.InvalidIntents,
	GatewayCloseCodes.InvalidShard,
	GatewayCloseCodes.ShardingRequired,
]);

const SESSION_ENDING_CLOSE_CODES: ReadonlySet<number> = new Set([
	GatewayCloseCodes.InvalidSeq,
	GatewayCloseCodes.SessionTimedOut,
]);

/**
 * Options for a {@link Gateway}.
 */
export interface GatewayOptions {
	/**
	 * The state of the Durable Object that owns the gateway. It must be SQLite-backed.
	 */
	context: DurableObjectState;
	/**
	 * Receives every modelled dispatch other than `READY` and `RESUMED`, which the
	 * gateway handles itself. The gateway does not catch a rejection.
	 */
	onDispatch: (payload: GatewayDispatch) => void | Promise<void>;
	/**
	 * Returns the bot token. Read at connect time, so a subclass getter or field override
	 * is visible.
	 */
	token: () => string;
}

/**
 * A snapshot of the gateway connection.
 */
export interface GatewayHealth {
	/**
	 * Whether Discord has accepted the session, so that updates arrive.
	 */
	connected: boolean;
	/**
	 * The last close of the socket that the gateway did not start itself, such as Discord
	 * rejecting the token with `4004`, and when it came. Null before the first.
	 */
	lastClose: GatewayRecord['lastClose'];
	/**
	 * The last sequence number received, or null before the first.
	 */
	lastSequence: number | null;
	/**
	 * When the gateway connects again, or null unless it waits to retry.
	 */
	retryAt: GatewayRecord['retryAt'];
	/**
	 * The ID of the session the next connection resumes, or null.
	 */
	sessionId: string | null;
	/**
	 * Where the connection is in its lifecycle. It is `handshaking` from `HELLO` until
	 * Discord accepts the session.
	 */
	status: Connection['status'];
}

interface Disconnected {
	readonly status: 'disconnected';
}

interface Connecting {
	readonly socket: WebSocket | null;
	readonly status: 'connecting';
	readonly watchdogAt: number;
}

interface Heartbeating {
	acknowledged: boolean;
	readonly heartbeatIntervalMs: number;
	sequence: number | null;
	readonly socket: WebSocket;
}

interface Handshaking extends Heartbeating {
	readonly status: 'handshaking';
	readonly watchdogAt: number;
}

interface Connected extends Heartbeating {
	readonly status: 'connected';
}

type Connection = Disconnected | Connecting | Handshaking | Connected;

interface Reconnect {
	closeReason?: string;
	delay: (failures: number) => number;
	resume: boolean;
}

const RECONNECT_NOW = {
	closeReason: 'Reconnect requested',
	delay: () => 0,
	resume: true,
} as const satisfies Reconnect;

/**
 * A Discord Gateway connection, owned and hosted by a SQLite-backed Durable Object.
 *
 * The gateway keeps one invariant once started: a connect is in flight, until Discord
 * accepts the session, with a watchdog alarm pending, or the socket is connected and
 * heartbeating on an alarm, or a retry is stored with an alarm pending at its time. An
 * evicted object is therefore always woken again, and {@link Gateway.start} converges
 * back to the invariant.
 *
 * ```ts
 * export class Presence extends DurableObject<Env> {
 * 	readonly #gateway = new Gateway({
 * 		context: this.ctx,
 * 		onDispatch: (payload) => this.handle(payload),
 * 		token: () => this.env.DISCORD_TOKEN,
 * 	});
 *
 * 	constructor(ctx: DurableObjectState, env: Env) {
 * 		super(ctx, env);
 * 		void this.#gateway.start();
 * 	}
 *
 * 	async alarm(info?: AlarmInvocationInfo): Promise<void> {
 * 		await this.#gateway.alarm(info);
 * 	}
 * }
 * ```
 */
export class Gateway {
	readonly #alarms: DurabilityAlarms<'heartbeat' | 'reconnect'>;
	#connection: Connection = {
		status: 'disconnected',
	};
	readonly #kv: DurableKV<typeof KEYS>;
	readonly #options: GatewayOptions;

	constructor(options: GatewayOptions) {
		this.#kv = new DurableKV({
			keys: KEYS,
			storage: options.context.storage,
		});
		this.#options = options;
		this.#alarms = new DurabilityAlarms({
			channel: ALARM_CHANNEL,
			context: options.context,
			handlers: {
				heartbeat: async () => this.#onHeartbeatAlarm(),
				reconnect: async (info) => this.#onReconnectAlarm(info),
			},
		});
	}

	/**
	 * Connects, unless the gateway is already connected or connecting, or a stored retry
	 * is not yet due. Safe to call any number of times, such as from the owning object's
	 * constructor on every wake.
	 */
	async start(): Promise<void> {
		if (this.#connection.status !== 'disconnected') return;

		const { retryAt } = this.#readRecord();
		if (retryAt !== null && Date.now() < retryAt) return;

		await this.#connect();
	}

	/**
	 * Connects now. While a retry is stored, such as the hour after Discord rejects the
	 * token, it skips the wait. While connected, it closes resumably and resumes the
	 * session on a new connection. Does nothing while a connect is in flight.
	 */
	async reconnect(): Promise<void> {
		const connection = this.#connection;
		if (connection.status === 'connecting' || connection.status === 'handshaking') {
			return;
		}

		if (connection.status === 'connected') {
			await this.#reconnect(RECONNECT_NOW);
			return;
		}

		this.#writeRecord({
			...this.#readRecord(),
			retryAt: null,
		});
		await this.#connect();
	}

	/**
	 * Runs the gateway's due alarms. The owning object's `alarm()` must delegate here,
	 * and nothing else may set the object's alarm.
	 */
	async alarm(info?: AlarmInvocationInfo): Promise<void> {
		await this.#alarms.alarm(info);
	}

	/**
	 * A snapshot of the connection and the session it resumes.
	 */
	get health(): GatewayHealth {
		const connection = this.#connection;
		const { lastClose, retryAt, session } = this.#readRecord();
		const heartbeating = this.#heartbeating;

		const lastSequence = heartbeating
			? heartbeating.sequence
			: (session?.sequence ?? null);

		return {
			connected: connection.status === 'connected',
			lastClose,
			lastSequence,
			retryAt: connection.status === 'disconnected' ? retryAt : null,
			sessionId: session?.id ?? null,
			status: connection.status,
		};
	}

	async #connect(): Promise<void> {
		const watchdogAt = Date.now() + CONNECT_TIMEOUT_MS;
		const attempt: Connection = {
			socket: null,
			status: 'connecting',
			watchdogAt,
		};
		this.#connection = attempt;
		await this.#alarms.reconnect(watchdogAt);

		const { session } = this.#readRecord();
		const url = new URL(session?.resumeUrl ?? (await getGatewayUrl()));
		if (this.#connection !== attempt) return;

		url.searchParams.set('v', '10');
		url.searchParams.set('encoding', 'json');

		const opened = Result.try(() => new WebSocket(url.href));
		if (opened.isErr()) {
			await this.#reconnect({
				delay: getBackoffDelay,
				resume: false,
			});
			return;
		}

		const socket = opened.value;
		this.#connection = {
			socket,
			status: 'connecting',
			watchdogAt,
		};
		socket.addEventListener('message', (event) => {
			void this.#onMessage(socket, event.data);
		});
		socket.addEventListener('close', (event) => {
			// TODO(@nurodev): Close the gateway socket from a `[shutdown]` or `[onHibernate]`
			// hook once it works without the `experimental` compatibility flag.
			// https://github.com/cloudflare/cloudflare-docs/pull/32877
			// https://github.com/cloudflare/workers-sdk/pull/17498
			void this.#onClose(socket, event.code);
		});
	}

	async #onMessage(socket: WebSocket, data: unknown): Promise<void> {
		const parsed = RawGatewayPayloadSchema.safeParse(data);
		if (!parsed.success) {
			this.#onUnmodelledFrame(socket, data);
			return;
		}

		const payload = parsed.data;
		if (payload.op === GatewayOpcodes.Hello) {
			await this.#onHello(socket, payload.d.heartbeat_interval);
			return;
		}

		const connection = this.#heartbeatingOn(socket);
		if (connection === null) return;

		if (typeof payload.s === 'number') {
			connection.sequence = payload.s;
		}

		switch (payload.op) {
			case GatewayOpcodes.Dispatch: {
				switch (payload.t) {
					case GatewayDispatchEvents.Ready: {
						this.#onAccepted(connection, {
							id: payload.d.session_id,
							resumeUrl: payload.d.resume_gateway_url,
							sequence: payload.s,
						});
						return;
					}
					case GatewayDispatchEvents.Resumed: {
						this.#onAccepted(connection, this.#readRecord().session);
						return;
					}
					default: {
						await this.#options.onDispatch(payload);
						return;
					}
				}
			}
			case GatewayOpcodes.Heartbeat: {
				await this.#beat(connection);
				return;
			}
			case GatewayOpcodes.HeartbeatAck: {
				connection.acknowledged = true;
				return;
			}
			case GatewayOpcodes.InvalidSession: {
				await this.#reconnect({
					closeReason: 'Invalid session',
					delay: getInvalidSessionDelay,
					resume: payload.d,
				});
				return;
			}
			case GatewayOpcodes.Reconnect: {
				await this.#reconnect(RECONNECT_NOW);
			}
		}
	}

	#onUnmodelledFrame(socket: WebSocket, data: unknown): void {
		const connection = this.#heartbeatingOn(socket);
		const envelope = readGatewayEnvelope(data);
		if (connection !== null && typeof envelope?.s === 'number') {
			connection.sequence = envelope.s;
		}
	}

	async #onHello(socket: WebSocket, heartbeatIntervalMs: number): Promise<void> {
		const connection = this.#connection;
		if (connection.status !== 'connecting' || connection.socket !== socket) return;

		const { session } = this.#readRecord();
		this.#connection = {
			acknowledged: true,
			heartbeatIntervalMs,
			sequence: session?.sequence ?? null,
			socket,
			status: 'handshaking',
			watchdogAt: connection.watchdogAt,
		};

		const token = this.#options.token();
		const payload: GatewaySendPayload = session
			? {
					d: {
						seq: session.sequence,
						session_id: session.id,
						token,
					},
					op: GatewayOpcodes.Resume,
				}
			: {
					d: {
						intents: GATEWAY_INTENTS,
						properties: IDENTIFY_PROPERTIES,
						token,
					},
					op: GatewayOpcodes.Identify,
				};
		socket.send(JSON.stringify(payload));

		await this.#alarms.heartbeat(
			Date.now() + Math.round(heartbeatIntervalMs * Math.random()),
		);
	}

	#onAccepted(
		{ acknowledged, heartbeatIntervalMs, sequence, socket }: Heartbeating,
		session: GatewayRecord['session'],
	): void {
		this.#connection = {
			acknowledged,
			heartbeatIntervalMs,
			sequence,
			socket,
			status: 'connected',
		};
		this.#writeRecord({
			...this.#readRecord(),
			failures: 0,
			retryAt: null,
			session,
		});
	}

	async #onClose(socket: WebSocket, code: number): Promise<void> {
		const connection = this.#connection;
		if (connection.status === 'disconnected' || connection.socket !== socket) return;

		this.#writeRecord({
			...this.#readRecord(),
			lastClose: {
				at: Date.now(),
				code,
			},
		});

		const fatal = FATAL_CLOSE_CODES.has(code);
		await this.#reconnect({
			delay: fatal ? () => FATAL_RETRY_DELAY_MS : getBackoffDelay,
			resume: !fatal && !SESSION_ENDING_CLOSE_CODES.has(code),
		});
	}

	async #onHeartbeatAlarm(): Promise<void> {
		const connection = this.#heartbeating;
		if (connection === null) return;

		if (connection.acknowledged) {
			await this.#beat(connection);
			return;
		}

		await this.#reconnect({
			closeReason: 'Heartbeat not acknowledged',
			delay: () => 0,
			resume: true,
		});
	}

	async #onReconnectAlarm({ scheduledTime }: DurableAlarmInfo): Promise<void> {
		const connection = this.#connection;
		const isWatchdog =
			'watchdogAt' in connection && scheduledTime === connection.watchdogAt;
		if (!isWatchdog) {
			await this.start();
			return;
		}

		await this.#reconnect({
			closeReason: 'Connect timed out',
			delay: getBackoffDelay,
			resume: true,
		});
	}

	get #heartbeating(): Handshaking | Connected | null {
		const connection = this.#connection;
		return connection.status === 'handshaking' || connection.status === 'connected'
			? connection
			: null;
	}

	#heartbeatingOn(socket: WebSocket): Handshaking | Connected | null {
		const connection = this.#heartbeating;
		return connection?.socket === socket ? connection : null;
	}

	async #beat(connection: Heartbeating): Promise<void> {
		connection.socket.send(
			JSON.stringify({
				d: connection.sequence,
				op: GatewayOpcodes.Heartbeat,
			} satisfies GatewaySendPayload),
		);
		connection.acknowledged = false;
		this.#saveSequence(connection);

		await this.#alarms.heartbeat(Date.now() + connection.heartbeatIntervalMs);
	}

	#saveSequence({ sequence }: Heartbeating): void {
		const record = this.#readRecord();
		if (record.session === null || sequence === null) return;

		this.#writeRecord({
			...record,
			session: {
				...record.session,
				sequence,
			},
		});
	}

	async #reconnect({ closeReason, delay, resume }: Reconnect): Promise<void> {
		const connection = this.#connection;
		if (closeReason !== undefined && connection.status !== 'disconnected') {
			connection.socket?.close(RESUMABLE_CLOSE_CODE, closeReason);
		}
		if (this.#heartbeating) this.#saveSequence(this.#heartbeating);
		this.#connection = {
			status: 'disconnected',
		};

		const record = this.#readRecord();
		const failures = record.failures + 1;
		const delayMs = delay(failures);
		const retryAt = delayMs === 0 ? null : Date.now() + delayMs;
		const session = resume && failures < MAX_RESUME_FAILURES ? record.session : null;
		this.#writeRecord({
			...record,
			failures,
			retryAt,
			session,
		});

		if (retryAt === null) {
			await this.#connect();
			return;
		}

		await this.#alarms.reconnect(retryAt);
	}

	#readRecord(): GatewayRecord {
		return panicOnStorageError(this.#kv.get.gateway()) ?? EMPTY_RECORD;
	}

	#writeRecord(record: GatewayRecord): void {
		panicOnStorageError(this.#kv.put.gateway(record));
	}
}

function getBackoffDelay(failures: number): number {
	const ceiling = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** (failures - 1));
	return Math.round(ceiling / 2 + (Math.random() * ceiling) / 2);
}

function getInvalidSessionDelay(): number {
	const spread = INVALID_SESSION_MAX_DELAY_MS - INVALID_SESSION_MIN_DELAY_MS;
	return Math.round(INVALID_SESSION_MIN_DELAY_MS + Math.random() * spread);
}
