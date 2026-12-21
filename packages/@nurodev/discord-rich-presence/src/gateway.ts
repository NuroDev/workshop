import { Result } from 'better-result';
import {
	GatewayCloseCodes,
	GatewayDispatchEvents,
	GatewayIntentBits,
	GatewayOpcodes,
} from 'discord-api-types/v10';
import type {
	GatewayIdentifyProperties,
	GatewaySendPayload,
} from 'discord-api-types/v10';
import { DurabilityAlarms } from 'durability';
import type { DurableAlarmInfo } from 'durability';

import { RawGatewayPayloadSchema, readGatewayEnvelope } from '#/schemas/discord.ts';
import type { GatewayDispatch } from '#/schemas/discord.ts';
import { GatewayRecordSchema } from '#/schemas/gateway.ts';
import type { GatewayRecord } from '#/schemas/gateway.ts';
import { getGatewayUrl } from '#/utils/gateway-url.ts';

export type { GatewayDispatch } from '#/schemas/discord.ts';

// Partitions the gateway's alarms and its record from the owning object's own.
const ALARM_CHANNEL = 'discord-rich-presence:gateway';
const RECORD_KEY = 'discord-rich-presence:gateway';

const BACKOFF_BASE_MS = 1_000;
const BACKOFF_CAP_MS = 60_000;
const CONNECT_TIMEOUT_MS = 30_000;
const FATAL_RETRY_DELAY_MS = 3_600_000;
const INVALID_SESSION_MIN_DELAY_MS = 1_000;
const INVALID_SESSION_MAX_DELAY_MS = 5_000;

// A session that has failed to resume this many times running is dropped, so a resume URL
// that no longer answers cannot keep the gateway from identifying afresh.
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

// These end the session, so the next connection identifies afresh.
const SESSION_CLOSE_CODES: ReadonlySet<number> = new Set([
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
	 * Whether the socket has received `HELLO` and is heartbeating.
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
	 * The ID of the session the next connection resumes, or null.
	 */
	sessionId: string | null;
	/**
	 * Where the connection is in its lifecycle.
	 */
	status: 'connected' | 'connecting' | 'disconnected';
}

interface Disconnected {
	readonly status: 'disconnected';
}

interface Connecting {
	// When this attempt's watchdog fires.
	readonly deadline: number;
	// Null while the gateway URL is being looked up.
	readonly socket: WebSocket | null;
	readonly status: 'connecting';
}

interface Connected {
	acknowledged: boolean;
	readonly heartbeatIntervalMs: number;
	sequence: number | null;
	readonly socket: WebSocket;
	readonly status: 'connected';
}

type Connection = Disconnected | Connecting | Connected;

interface Reconnect {
	/**
	 * Milliseconds until the next connect, given the failure count including this one.
	 * Zero connects at once.
	 */
	delay: (failures: number) => number;
	/**
	 * Whether the next connect resumes the session, rather than identifying afresh.
	 */
	resume: boolean;
}

/**
 * A Discord Gateway connection, owned and hosted by a SQLite-backed Durable Object.
 *
 * The gateway keeps one invariant once started: a connect is in flight with a watchdog
 * alarm pending, or the socket is connected and heartbeating on an alarm, or a retry is
 * stored with an alarm pending at its time. An evicted object is therefore always woken
 * again, and {@link Gateway.start} converges back to the invariant.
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
	#connection: Connection = { status: 'disconnected' };
	readonly #options: GatewayOptions;

	constructor(options: GatewayOptions) {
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
		const { lastClose, session } = this.#readRecord();

		const lastSequence =
			connection.status === 'connected'
				? connection.sequence
				: (session?.sequence ?? null);

		return {
			connected: connection.status === 'connected',
			lastClose,
			lastSequence,
			sessionId: session?.id ?? null,
			status: connection.status,
		};
	}

	async #connect(): Promise<void> {
		const deadline = Date.now() + CONNECT_TIMEOUT_MS;
		const connecting: Connection = { deadline, socket: null, status: 'connecting' };
		this.#connection = connecting;
		await this.#alarms.reconnect(deadline);

		const { session } = this.#readRecord();
		const url = new URL(session?.resumeUrl ?? (await getGatewayUrl()));
		// The watchdog abandons an attempt whose lookup outlives it.
		if (this.#connection !== connecting) return;

		url.searchParams.set('v', '10');
		url.searchParams.set('encoding', 'json');

		const opened = Result.try(() => new WebSocket(url.href));
		if (opened.isErr()) {
			// A URL the WebSocket constructor rejects fails the same way next time, so drop the
			// session that supplied it.
			await this.#reconnect({
				delay: getBackoffDelay,
				resume: false,
			});
			return;
		}

		const socket = opened.value;
		this.#connection = { deadline, socket, status: 'connecting' };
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

		const connection = this.#connectedOn(socket);
		// Discord sends nothing before `HELLO`.
		if (connection === null) return;

		if (typeof payload.s === 'number') {
			connection.sequence = payload.s;
		}

		switch (payload.op) {
			case GatewayOpcodes.Dispatch: {
				switch (payload.t) {
					case GatewayDispatchEvents.Ready: {
						this.#writeRecord({
							...this.#readRecord(),
							failures: 0,
							retryAt: null,
							session: {
								id: payload.d.session_id,
								resumeUrl: payload.d.resume_gateway_url,
								sequence: payload.s,
							},
						});
						return;
					}
					case GatewayDispatchEvents.Resumed: {
						this.#writeRecord({
							...this.#readRecord(),
							failures: 0,
							retryAt: null,
						});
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
				connection.socket.close(RESUMABLE_CLOSE_CODE, 'Invalid session');
				await this.#reconnect({
					delay: getInvalidSessionDelay,
					resume: payload.d,
				});
				return;
			}
			case GatewayOpcodes.Reconnect: {
				connection.socket.close(RESUMABLE_CLOSE_CODE, 'Reconnect requested');
				await this.#reconnect({
					delay: () => 0,
					resume: true,
				});
			}
		}
	}

	// A frame outside the modelled payloads still advances the sequence when it carries one.
	#onUnmodelledFrame(socket: WebSocket, data: unknown): void {
		const connection = this.#connectedOn(socket);
		const envelope = readGatewayEnvelope(data);
		if (connection !== null && typeof envelope?.s === 'number') {
			connection.sequence = envelope.s;
		}
	}

	async #onHello(socket: WebSocket, heartbeatIntervalMs: number): Promise<void> {
		const connection = this.#connection;
		// `HELLO` opens a connection once. Answering a repeat would identify twice.
		if (connection.status !== 'connecting' || connection.socket !== socket) return;

		const { session } = this.#readRecord();
		this.#connection = {
			acknowledged: true,
			heartbeatIntervalMs,
			sequence: session?.sequence ?? null,
			socket,
			status: 'connected',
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

	async #onClose(socket: WebSocket, code: number): Promise<void> {
		const connection = this.#connection;
		// The close of a socket the gateway already left, such as one it closed itself.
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
			resume: !fatal && !SESSION_CLOSE_CODES.has(code),
		});
	}

	async #onHeartbeatAlarm(): Promise<void> {
		const connection = this.#connection;
		// An occurrence left over from a connection that has since ended.
		if (connection.status !== 'connected') return;

		if (connection.acknowledged) {
			await this.#beat(connection);
			return;
		}

		// No ACK since the last beat, so the connection is a zombie.
		connection.socket.close(RESUMABLE_CLOSE_CODE, 'Heartbeat not acknowledged');
		await this.#reconnect({
			delay: () => 0,
			resume: true,
		});
	}

	async #onReconnectAlarm({ scheduledTime }: DurableAlarmInfo): Promise<void> {
		const connection = this.#connection;
		// Only the current attempt's own watchdog ends it. Any other occurrence, such as the
		// retry that woke the object, converges like a wake.
		if (connection.status !== 'connecting' || scheduledTime !== connection.deadline) {
			await this.start();
			return;
		}

		connection.socket?.close(RESUMABLE_CLOSE_CODE, 'No HELLO received');
		await this.#reconnect({
			delay: getBackoffDelay,
			resume: true,
		});
	}

	#connectedOn(socket: WebSocket): Connected | null {
		const connection = this.#connection;
		return connection.status === 'connected' && connection.socket === socket
			? connection
			: null;
	}

	async #beat(connection: Connected): Promise<void> {
		connection.socket.send(
			JSON.stringify({
				d: connection.sequence,
				op: GatewayOpcodes.Heartbeat,
			} satisfies GatewaySendPayload),
		);
		connection.acknowledged = false;
		this.#checkpoint(connection);

		await this.#alarms.heartbeat(Date.now() + connection.heartbeatIntervalMs);
	}

	// Stores the live sequence in the session, so a restart resumes from it.
	#checkpoint({ sequence }: Connected): void {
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

	// Leaves the current connection, which the caller has closed if it needed to, and
	// connects again now or stores a retry with an alarm at its time.
	async #reconnect({ delay, resume }: Reconnect): Promise<void> {
		const connection = this.#connection;
		if (connection.status === 'connected') this.#checkpoint(connection);
		this.#connection = { status: 'disconnected' };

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
		const parsed = GatewayRecordSchema.safeParse(
			this.#options.context.storage.kv.get(RECORD_KEY),
		);
		return parsed.success ? parsed.data : EMPTY_RECORD;
	}

	#writeRecord(record: GatewayRecord): void {
		this.#options.context.storage.kv.put(RECORD_KEY, record);
	}
}

// Exponential from one second, doubling per failure up to a minute, landing between half
// and all of that ceiling.
function getBackoffDelay(failures: number): number {
	const ceiling = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** (failures - 1));
	return Math.round(ceiling / 2 + (Math.random() * ceiling) / 2);
}

function getInvalidSessionDelay(): number {
	const spread = INVALID_SESSION_MAX_DELAY_MS - INVALID_SESSION_MIN_DELAY_MS;
	return Math.round(INVALID_SESSION_MIN_DELAY_MS + Math.random() * spread);
}
