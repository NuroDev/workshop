import { Result } from 'better-result';
import { DurableObject } from 'cloudflare:workers';
import {
	GatewayCloseCodes,
	GatewayDispatchEvents,
	GatewayOpcodes,
} from 'discord-api-types/v10';
import type { GatewayDispatchPayload, GatewaySendPayload } from 'discord-api-types/v10';

import { RawGatewayPayloadSchema, readGatewayEnvelope } from '#/schemas/discord.ts';
import type { GatewayPayload } from '#/schemas/discord.ts';
import type { Session } from '#/schemas/session.ts';
import { DEFAULT_GATEWAY_ENDPOINT, GATEWAY_INTENTS } from '#/utils/constants.ts';
import { getGatewayUrl } from '#/utils/gateway.ts';
import { log } from '#/utils/log.ts';
import { deleteEntry, readEntry, SESSION_ENTRY, writeEntry } from '#/utils/storage.ts';

type GatewayDispatch = Extract<GatewayPayload, { op: GatewayOpcodes.Dispatch }>;

// Discord sessions typically expire after about 5 minutes of inactivity, so a
// session that was last active more than 4 minutes ago is not resumed.
const MAX_SESSION_IDLE_TIME = 4 * 60 * 1_000;

// A new connection fails the same way after one of these, for example because of a wrong
// token. Discord resets the token of a bot that identifies too often, so do not retry.
const FATAL_CLOSE_CODES = new Set<number>([
	GatewayCloseCodes.AuthenticationFailed,
	GatewayCloseCodes.InvalidShard,
	GatewayCloseCodes.ShardingRequired,
	GatewayCloseCodes.InvalidAPIVersion,
	GatewayCloseCodes.InvalidIntents,
	GatewayCloseCodes.DisallowedIntents,
]);

const ENDED_SESSION_CLOSE_CODES = new Set<number>([
	GatewayCloseCodes.InvalidSeq,
	GatewayCloseCodes.SessionTimedOut,
]);

/**
 * Base Durable Object that maintains a persistent connection to the Discord Gateway
 * WebSocket API.
 *
 * Handles `Hello`/`Identify`/`Resume`, heartbeating via DO alarms, automatic reconnection
 * with `setAlarm`, and session persistence in DO storage so that short-lived disconnects
 * can resume their session without re-identifying.
 *
 * Subclasses implement `onStartup` (to set credentials with `setToken`) and `onDispatch`
 * (to react to gateway events). `alarm` is public only because the DO runtime needs it.
 * Do not override it.
 */
export class DiscordGateway<E = Cloudflare.Env> extends DurableObject<E> {
	private _gatewayUrl = DEFAULT_GATEWAY_ENDPOINT;
	private _heartbeatInterval: number | null = null;
	private _lastSequence: number | null = null;
	private _resumeUrl: string | null = null;
	private _sessionId: string | null = null;
	private _socket: WebSocket | null = null;
	private _token: string | null = null;

	constructor(state: DurableObjectState, env: E, url?: string) {
		super(state, env);

		if (url) this._gatewayUrl = url;

		void this.ctx.blockConcurrencyWhile(async (): Promise<void> => {
			// Restore the previous session state from storage, if it exists and is still valid
			const [previousSession, gatewayUrl] = await Promise.all([
				readEntry(this.ctx.storage, SESSION_ENTRY),
				getGatewayUrl(),
			]);
			if (previousSession) await this._restoreSession(previousSession);

			this._gatewayUrl = gatewayUrl;

			await this.onStartup();

			if (!this.gatewayEnabled) return;

			await this._connect();
		});
	}

	/**
	 * Whether this Durable Object should open and maintain a Discord Gateway WebSocket
	 * connection.
	 *
	 * Subclasses override this to keep an environment from holding a gateway session. For
	 * example, Cloudflare Previews share the production bot token and must not compete
	 * with the production instance for the same gateway session.
	 */
	protected get gatewayEnabled(): boolean {
		return true;
	}

	/**
	 * Connection state of the gateway socket, for health checks.
	 */
	public get gatewayHealth(): {
		connected: boolean;
		lastSequence: number | null;
		sessionId: string | null;
	} {
		return {
			connected: this._socket !== null,
			lastSequence: this._lastSequence,
			sessionId: this._sessionId,
		};
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	public async alarm(): Promise<void> {
		if (!this._socket) {
			if (this.gatewayEnabled) await this._connect();
			return;
		}

		if (this._socket.readyState !== WebSocket.OPEN) {
			log.warn('WebSocket not open, skipping heartbeat');
			// oxlint-disable-next-line nurodev/cloudflare/require-alarm-rearm -- The socket sets the next alarm when it says `Hello` or closes.
			return;
		}

		log.info('Sending `Heartbeat` event');
		this._sendHeartbeat();

		await this._storeSession();

		// Set the alarm to send the next heartbeat.
		// oxlint-disable-next-line nurodev/cloudflare/require-alarm-rearm -- `Hello` brings the interval, and sets the next alarm.
		if (!this._heartbeatInterval) return;

		await this.ctx.storage.setAlarm(Date.now() + this._heartbeatInterval);
	}

	/**
	 * Runs once while the Durable Object starts, before the gateway connection opens.
	 * Override it to call `setToken`.
	 */
	public onStartup(): void | Promise<void> {}

	/**
	 * Runs for every dispatch event that is modeled. Override it to react to gateway
	 * events.
	 *
	 * @param _payload The dispatch payload
	 */
	public onDispatch(_payload: GatewayDispatchPayload): void | Promise<void> {}

	/**
	 * Sets the bot token the Durable Object identifies with. Call it from `onStartup`.
	 *
	 * @param token The Discord bot token
	 */
	public setToken(token: string): void {
		this._token = token;
	}

	private async _restoreSession(session: Session): Promise<void> {
		const idleTime = Date.now() - session.lastActiveAt;
		const idle = `${Math.round(idleTime / 1000)}s`;

		if (idleTime >= MAX_SESSION_IDLE_TIME) {
			log.info('Session is too old. Creating a new session', { idle });
			await deleteEntry(this.ctx.storage, SESSION_ENTRY);
			return;
		}

		this._lastSequence = session.lastSequence;
		this._resumeUrl = session.resumeUrl;
		this._sessionId = session.sessionId;

		log.info('Restored session from storage', {
			idle,
			sessionId: session.sessionId,
		});
	}

	/**
	 * Stores the current session, so the Durable Object can resume it after a restart.
	 */
	private async _storeSession(): Promise<void> {
		if (!this._sessionId || !this._resumeUrl) return;

		await writeEntry(this.ctx.storage, SESSION_ENTRY, {
			lastActiveAt: Date.now(),
			lastSequence: this._lastSequence,
			resumeUrl: this._resumeUrl,
			sessionId: this._sessionId,
		});
	}

	private async _connect(): Promise<void> {
		log.info('Connecting to Discord Gateway...');

		const opened = Result.try(() => this._openSocket());
		if (opened.isOk()) return;

		log.error('Failed to connect to Discord Gateway', opened.error);

		// Schedule reconnection after 10 seconds
		await this.ctx.storage.setAlarm(Date.now() + 10_000);
	}

	// TODO(@nurodev): Close the gateway socket from an `[onHibernate]` hook once Durable Objects support it.
	// https://github.com/cloudflare/workers-sdk/pull/17498
	private _openSocket(): void {
		// Use resume URL if we have a session, otherwise use the main gateway URL
		const socketUrl = new URL(
			this._resumeUrl && this._sessionId ? this._resumeUrl : this._gatewayUrl,
		);
		socketUrl.searchParams.set('v', '10');
		socketUrl.searchParams.set('encoding', 'json');

		const socket = new WebSocket(socketUrl.href);
		this._socket = socket;
		let hasAnswered = false;

		socket.addEventListener('open', (): void => {
			log.info('Gateway connection established');
		});

		socket.addEventListener('message', (event): void => {
			hasAnswered = true;
			void this._receiveFrame(event.data);
		});

		socket.addEventListener('close', (event): void => {
			log.info('Gateway connection closed', {
				code: event.code,
				reason: event.reason,
			});
			void this._handleClose(event.code, hasAnswered);
		});

		socket.addEventListener('error', (event): void => {
			log.error('WebSocket error', event);
		});
	}

	private async _handleClose(code: number, hasAnswered: boolean): Promise<void> {
		this._socket = null;

		if (FATAL_CLOSE_CODES.has(code)) {
			log.error('Discord refused the connection, not reconnecting', { code });
			await this.ctx.storage.deleteAlarm();
			return;
		}

		// Without a session, the next connection uses the main gateway URL and identifies
		if (!hasAnswered || ENDED_SESSION_CLOSE_CODES.has(code)) {
			await this._clearSession();
		}

		// Schedule reconnection after 5 seconds
		await this.ctx.storage.setAlarm(Date.now() + 5_000);
	}

	private async _clearSession(): Promise<void> {
		this._lastSequence = null;
		this._resumeUrl = null;
		this._sessionId = null;

		await deleteEntry(this.ctx.storage, SESSION_ENTRY);
	}

	private _send(payload: GatewaySendPayload): void {
		this._socket?.send(JSON.stringify(payload));
	}

	private _sendHeartbeat(): void {
		this._send({
			d: this._lastSequence,
			op: GatewayOpcodes.Heartbeat,
		});
	}

	private async _receiveFrame(raw: unknown): Promise<void> {
		const parsed = await RawGatewayPayloadSchema.safeParseAsync(raw);
		if (parsed.success) {
			const handled = await Result.tryPromise(async () =>
				this._handlePayload(parsed.data),
			);
			if (handled.isErr()) log.error('Error handling message', handled.error);
			return;
		}

		// Ignore unmodeled frames while keeping their sequence in sync.
		const envelope = readGatewayEnvelope(raw);
		if (!envelope) {
			log.error('Error handling message', parsed.error);
			return;
		}

		if (typeof envelope.s === 'number') this._lastSequence = envelope.s;

		log.debug('Ignoring a gateway frame that is not modeled', {
			op: envelope.op,
			t: envelope.t ?? null,
		});
	}

	private async _handlePayload(payload: GatewayPayload): Promise<void> {
		// Update sequence number
		if (typeof payload.s === 'number') this._lastSequence = payload.s;

		switch (payload.op) {
			case GatewayOpcodes.Hello: {
				await this._handleHello(payload.d.heartbeat_interval);
				break;
			}
			case GatewayOpcodes.Heartbeat: {
				log.info('Received `Heartbeat` request, sending immediate heartbeat');

				this._sendHeartbeat();

				// Reset the regular heartbeat cadence
				if (this._heartbeatInterval) {
					await this.ctx.storage.setAlarm(Date.now() + this._heartbeatInterval);
				}

				break;
			}
			case GatewayOpcodes.HeartbeatAck: {
				log.info('Received `HeartbeatAck` event');
				break;
			}
			case GatewayOpcodes.Dispatch: {
				await this._handleDispatch(payload);
				break;
			}
			case GatewayOpcodes.InvalidSession: {
				log.warn('Invalid session, reconnecting with new session');

				await this._clearSession();

				this._socket?.close();

				break;
			}
			case GatewayOpcodes.Reconnect: {
				log.info('Server requested reconnect');

				this._socket?.close();

				break;
			}
			default: {
				break;
			}
		}
	}

	private async _handleHello(heartbeatInterval: number): Promise<void> {
		this._heartbeatInterval = heartbeatInterval;

		// Schedule the first heartbeat event (with jitter)
		const jitter = Math.random() * heartbeatInterval;
		await this.ctx.storage.setAlarm(Date.now() + jitter);

		if (this._sessionId && this._resumeUrl) {
			log.info('Sending `Resume` event', {
				seq: this._lastSequence,
				sessionId: this._sessionId,
			});

			this._send({
				d: {
					seq: this._lastSequence ?? 0,
					session_id: this._sessionId,
					token: this._token ?? '',
				},
				op: GatewayOpcodes.Resume,
			});
			return;
		}

		log.info('Sending `Identify` event');
		this._send({
			d: {
				intents: GATEWAY_INTENTS,
				properties: {
					browser: 'cf-durable-object',
					device: 'cf-durable-object',
					os: 'linux',
				},
				token: this._token ?? '',
			},
			op: GatewayOpcodes.Identify,
		});
	}

	private async _handleDispatch(payload: GatewayDispatch): Promise<void> {
		switch (payload.t) {
			case GatewayDispatchEvents.Ready: {
				log.info('Received `Ready` event');

				this._sessionId = payload.d.session_id;
				this._resumeUrl = payload.d.resume_gateway_url;

				await this._storeSession();

				break;
			}
			case GatewayDispatchEvents.Resumed: {
				log.info('Session `Resumed` event successfully');
				break;
			}
			default: {
				break;
			}
		}

		// oxlint-disable-next-line nurodev/prefer-satisfies -- The schema models a subset of each dispatch payload, so its output type is narrower than Discord's.
		await this.onDispatch(payload as unknown as GatewayDispatchPayload);
	}
}
