import { DurableObject } from 'cloudflare:workers';
import {
	GatewayDispatchEvents,
	type GatewayDispatchPayload,
	GatewayOpcodes,
	type GatewaySendPayload,
} from 'discord-api-types/v10';

import { RawGatewayPayloadSchema, readGatewayEnvelope } from '#/schemas/discord.ts';
import { GATEWAY_INTENTS } from '#/utils/constants.ts';
import { getGatewayUrl } from '#/utils/gateway.ts';
import { log } from '#/utils/log.ts';

interface StoredSession {
	lastSequence: number | null;
	resumeUrl: string;
	sessionId: string;
	updatedAt: number;
}

const SESSION_STORAGE_KEY = 'gateway:session';

/**
 * Discord sessions typically expire after ~5 minutes without a connection, so
 * a stored session older than this is not worth resuming.
 */
const SESSION_MAX_AGE_MS = 4 * 60 * 1_000;

const HELLO_TIMEOUT_MS = 30_000;

const MAX_RECONNECT_DELAY_MS = 60_000;

/**
 * A close code that is not 1000 or 1001, so Discord keeps the session resumable.
 *
 * @see https://discord.com/developers/docs/events/gateway#initiating-a-disconnect
 */
const RESUMABLE_CLOSE_CODE = 4000;

/**
 * Close codes after which Discord says not to reconnect.
 *
 * @see https://discord.com/developers/docs/topics/opcodes-and-status-codes#gateway-gateway-close-event-codes
 */
const FATAL_CLOSE_CODES = new Set([4004, 4010, 4011, 4012, 4013, 4014]);

/**
 * Base Durable Object that maintains a persistent connection to the
 * Discord Gateway WebSocket API.
 *
 * Handles `Hello`/`Identify`/`Resume`, heartbeating via DO alarms,
 * automatic reconnection with `setAlarm`, and session persistence in
 * DO storage so that short-lived disconnects can resume their session
 * without re-identifying.
 *
 * Subclasses implement `onStartup` (to set credentials) and `onDispatch`
 * (to react to gateway events). The `@deprecated`-marked methods are
 * public only because the DO runtime needs them — do not override.
 */
export class DiscordGatewayListener<E = Cloudflare.Env> extends DurableObject<E> {
	private _awaitingAck = false;
	private _gatewayUrl: string | null = null;
	private _heartbeatInterval: number | null = null;
	private _helloDeadline = 0;
	private _lastSequence: number | null = null;
	private _reconnectAttempts = 0;
	private _resumeUrl: string | null = null;
	private _sessionId: string | null = null;
	private _socket: WebSocket | null = null;
	private _token: string | null = null;

	constructor(state: DurableObjectState, env: E, url?: string) {
		super(state, env);

		this.ctx.blockConcurrencyWhile(async (): Promise<void> => {
			const [session, gatewayUrl] = await Promise.all([
				this.ctx.storage.get<StoredSession>(SESSION_STORAGE_KEY),
				url ?? getGatewayUrl(),
			]);
			if (session) {
				const sessionAge = Date.now() - session.updatedAt;

				if (sessionAge < SESSION_MAX_AGE_MS) {
					this._lastSequence = session.lastSequence;
					this._resumeUrl = session.resumeUrl;
					this._sessionId = session.sessionId;

					log.info('Restored session from storage', {
						age: `${Math.round(sessionAge / 1000)}s`,
						sessionId: session.sessionId,
					});
				} else {
					log.info('Session is too old. Creating a new session', {
						age: `${Math.round(sessionAge / 1000)}s`,
					});
					await this.ctx.storage.delete(SESSION_STORAGE_KEY);
				}
			}

			this._gatewayUrl = gatewayUrl;

			await this.onStartup();

			if (this.gatewayEnabled) await this._connect();
		});
	}

	/**
	 * Whether this listener should open and maintain a Discord Gateway
	 * WebSocket connection.
	 *
	 * Subclasses override this to keep an environment from holding a gateway
	 * session — for example Cloudflare Previews, which share the production
	 * bot token and must not compete with the production listener for the
	 * same gateway session.
	 */
	protected get gatewayEnabled(): boolean {
		return true;
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	public async alarm(): Promise<void> {
		if (!this.gatewayEnabled) return;

		if (!this._socket) return this._connect();

		if (this._heartbeatInterval === null) {
			if (Date.now() < this._helloDeadline)
				return this.ctx.storage.setAlarm(this._helloDeadline);

			log.warn('No `Hello` received, reconnecting');
			return this._dropConnection(RESUMABLE_CLOSE_CODE);
		}

		if (this._awaitingAck) {
			log.warn('No `HeartbeatAck` received since the last heartbeat, reconnecting');
			return this._dropConnection(RESUMABLE_CLOSE_CODE);
		}

		log.info('Sending `Heartbeat` event');
		this._sendHeartbeat();

		await this._saveSession();
		await this.ctx.storage.setAlarm(Date.now() + this._heartbeatInterval);
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	public onStartup(): void | Promise<void> {
		return Promise.resolve();
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	public onDispatch(_payload: GatewayDispatchPayload): void | Promise<void> {
		return Promise.resolve();
	}

	private async _connect(): Promise<void> {
		log.info('Connecting to Discord Gateway...');

		if (!this._gatewayUrl) throw new Error('No or invalid gateway URL provided.');

		try {
			// Use resume URL if we have a session, otherwise use the main gateway URL
			const socketUrl = new URL(
				this._resumeUrl && this._sessionId ? this._resumeUrl : this._gatewayUrl,
			);
			socketUrl.searchParams.set('v', '10');
			socketUrl.searchParams.set('encoding', 'json');

			const socket = new WebSocket(socketUrl.href);
			this._socket = socket;
			this._awaitingAck = false;
			this._heartbeatInterval = null;
			this._helloDeadline = Date.now() + HELLO_TIMEOUT_MS;

			socket.addEventListener('open', (): void => {
				log.info('Gateway connection established');
			});

			socket.addEventListener('message', async (event): Promise<void> => {
				if (this._socket !== socket) return;

				let parsed = false;
				try {
					const payload = await RawGatewayPayloadSchema.parseAsync(event.data);
					parsed = true;

					// Update sequence number
					if (typeof payload.s === 'number') this._lastSequence = payload.s;

					switch (payload.op) {
						case GatewayOpcodes.Hello: {
							this._heartbeatInterval = payload.d.heartbeat_interval;

							// Schedule the first heartbeat event (with jitter)
							const jitter = Math.random() * this._heartbeatInterval;
							await this.ctx.storage.setAlarm(Date.now() + jitter);

							if (this._sessionId && this._resumeUrl) {
								log.info('Sending `Resume` event', {
									seq: this._lastSequence,
									sessionId: this._sessionId,
								});

								this._socket?.send(
									JSON.stringify({
										d: {
											seq: this._lastSequence as number,
											session_id: this._sessionId as string,
											token: this._token as string,
										},
										op: GatewayOpcodes.Resume,
									} satisfies GatewaySendPayload),
								);
								break;
							}

							log.info('Sending `Identify` event');
							this._socket?.send(
								JSON.stringify({
									d: {
										intents: GATEWAY_INTENTS,
										properties: {
											browser: 'cf-durable-object',
											device: 'cf-durable-object',
											os: 'linux',
										},
										token: this._token as string,
									},
									op: GatewayOpcodes.Identify,
								} satisfies GatewaySendPayload),
							);
							break;
						}
						case GatewayOpcodes.Heartbeat: {
							log.info(
								'Received `Heartbeat` request, sending immediate heartbeat',
							);

							this._sendHeartbeat();

							// Reset the regular heartbeat cadence
							if (this._heartbeatInterval)
								await this.ctx.storage.setAlarm(
									Date.now() + this._heartbeatInterval,
								);

							break;
						}
						case GatewayOpcodes.HeartbeatAck: {
							log.info('Received `HeartbeatAck` event');
							this._awaitingAck = false;
							break;
						}
						case GatewayOpcodes.Dispatch: {
							switch (payload.t) {
								case GatewayDispatchEvents.Ready: {
									log.info('Received `Ready` event');

									this._reconnectAttempts = 0;
									this._sessionId = payload.d.session_id;
									this._resumeUrl = payload.d.resume_gateway_url;

									await this._saveSession();

									break;
								}
								case GatewayDispatchEvents.Resumed: {
									log.info('Session `Resumed` event successfully');
									this._reconnectAttempts = 0;
									break;
								}
							}

							await this.onDispatch(payload as GatewayDispatchPayload);
							break;
						}
						case GatewayOpcodes.InvalidSession: {
							if (payload.d) {
								log.warn('Invalid session, reconnecting to resume it');
							} else {
								log.warn(
									'Invalid session, reconnecting with new session',
								);

								this._lastSequence = null;
								this._resumeUrl = null;
								this._sessionId = null;

								await this.ctx.storage.delete(SESSION_STORAGE_KEY);
							}

							// Discord asks for a random 1-5 second wait before reconnecting
							await this._dropConnection(
								payload.d ? RESUMABLE_CLOSE_CODE : 1000,
								1_000 + Math.random() * 4_000,
							);

							break;
						}
						case GatewayOpcodes.Reconnect: {
							log.info('Server requested reconnect');

							await this._dropConnection(RESUMABLE_CLOSE_CODE, 0);

							break;
						}
					}
				} catch (error) {
					// Ignore unmodeled frames while keeping their sequence in sync.
					// Errors from parsed frames are still reported.
					if (!parsed) {
						const envelope = readGatewayEnvelope(event.data);

						if (envelope) {
							if (typeof envelope.s === 'number')
								this._lastSequence = envelope.s;

							log.debug(
								'Ignoring a gateway frame the listener does not model',
								{
									op: envelope.op,
									t: envelope.t ?? null,
								},
							);
							return;
						}
					}

					log.error('Error handling message', error);
				}
			});

			socket.addEventListener('close', async (event): Promise<void> => {
				if (this._socket !== socket) return;

				log.info('Gateway connection closed', {
					code: event.code,
					reason: event.reason,
				});
				this._socket = null;
				this._heartbeatInterval = null;

				try {
					if (FATAL_CLOSE_CODES.has(event.code)) {
						log.error('Gateway closed with a fatal code, not reconnecting', {
							code: event.code,
						});
						return await this.ctx.storage.deleteAlarm();
					}

					await this._scheduleReconnect();
				} catch (error) {
					log.error('Failed to schedule reconnection', error);
				}
			});

			socket.addEventListener('error', (event): void => {
				log.error('WebSocket error', event);
			});

			await this.ctx.storage.setAlarm(this._helloDeadline);
		} catch (error) {
			log.error('Failed to connect to Discord Gateway', error);

			this._socket = null;
			await this._scheduleReconnect();
		}
	}

	/**
	 * Close the current socket without waiting for its `close` event, which a
	 * dead connection may never deliver, and schedule a reconnect.
	 */
	private async _dropConnection(code: number, delayMs?: number): Promise<void> {
		const socket = this._socket;
		this._socket = null;
		this._heartbeatInterval = null;

		try {
			socket?.close(code, 'Reconnecting');
		} catch (error) {
			log.warn('Failed to close the gateway connection', error);
		}

		await this._scheduleReconnect(delayMs);
	}

	private async _scheduleReconnect(
		delayMs = Math.min(1_000 * 2 ** this._reconnectAttempts, MAX_RECONNECT_DELAY_MS),
	): Promise<void> {
		this._reconnectAttempts++;

		log.info('Scheduling reconnection', { delay: `${Math.round(delayMs)}ms` });
		await this.ctx.storage.setAlarm(Date.now() + delayMs);
	}

	private async _saveSession(): Promise<void> {
		if (!this._sessionId || !this._resumeUrl) return;

		await this.ctx.storage.put(SESSION_STORAGE_KEY, {
			lastSequence: this._lastSequence,
			resumeUrl: this._resumeUrl,
			sessionId: this._sessionId,
			updatedAt: Date.now(),
		} satisfies StoredSession);
	}

	private _sendHeartbeat(): void {
		this._awaitingAck = true;
		this._socket?.send(
			JSON.stringify({
				d: this._lastSequence,
				op: GatewayOpcodes.Heartbeat,
			} satisfies GatewaySendPayload),
		);
	}

	/**
	 * @deprecated Do not override internal methods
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
	public setToken(token: string): void {
		this._token = token;
	}
}
