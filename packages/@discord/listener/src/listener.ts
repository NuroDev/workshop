import { DurableObject } from 'cloudflare:workers';
import {
	GatewayDispatchEvents,
	type GatewayDispatchPayload,
	GatewayOpcodes,
	type GatewaySendPayload,
} from 'discord-api-types/v10';

import { RawGatewayPayloadSchema, readGatewayEnvelope } from '#schemas/discord';
import { GATEWAY_INTENTS } from '#utils/constants';
import { getGatewayUrl } from '#utils/gateway';
import { log } from '#utils/log';

interface Session {
	createdAt: number;
	id: string;
	lastSequence: number;
	resumeUrl: string;
}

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
	private _gatewayUrl: string | null = null;
	private _heartbeatInterval: number | null = null;
	private _lastSequence: number | null = null;
	private _resumeUrl: string | null = null;
	private _session: Session | null = null;
	private _sessionId: string | null = null;
	private _socket: WebSocket | null = null;
	private _token: string | null = null;

	constructor(state: DurableObjectState, env: E, url?: string) {
		super(state, env);

		if (url) this._gatewayUrl = url;

		this.ctx.blockConcurrencyWhile(async (): Promise<void> => {
			// Restore the previous session state from storage, if it exists and is still valid
			const [previousSession, gatewayUrl] = await Promise.all([
				this.ctx.storage.get<Session>('gateway:session'),
				getGatewayUrl(),
			]);
			if (previousSession) {
				// Discord sessions typically expire after ~5 minutes of inactivity
				// Don't attempt to resume if session is older than 4 minutes
				const sessionAge = Date.now() - previousSession.createdAt;
				const maxSessionAge = 4 * 60 * 1_000; // 4 minutes

				if (sessionAge < maxSessionAge) {
					this._session = {
						createdAt: previousSession.createdAt,
						id: previousSession.id,
						lastSequence: previousSession.lastSequence,
						resumeUrl: previousSession.resumeUrl,
					};

					log.info('Restored session from storage', {
						age: `${Math.round(sessionAge / 1000)}s`,
						sessionId: this._session?.id,
					});
				} else {
					log.info('Session is too old. Creating a new session', {
						age: `${Math.round(sessionAge / 1000)}s`,
					});
					await this.ctx.storage.delete('gateway:session');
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
		log.info('Sending `Heartbeat` event');

		if (!this._socket || this._socket.readyState !== WebSocket.OPEN)
			return log.warn('WebSocket not open, skipping heartbeat');

		this._socket.send(
			JSON.stringify({
				d: this._lastSequence,
				op: GatewayOpcodes.Heartbeat,
			} satisfies GatewaySendPayload),
		);

		// Update last sequence in storage.
		if (this._sessionId) {
			const existingSession = await this.ctx.storage.get<Session>('session');
			await this.ctx.storage.put('session', {
				createdAt: existingSession?.createdAt || Date.now(),
				lastSequence: this._lastSequence,
				resumeUrl: this._resumeUrl,
				sessionId: this._sessionId,
			});
		}

		// Set the alarm to send the next heartbeat.
		if (this._heartbeatInterval)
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

			socket.addEventListener('open', (): void => {
				log.info('Gateway connection established');
			});

			socket.addEventListener('message', async (event): Promise<void> => {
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

							this._socket?.send(
								JSON.stringify({
									d: this._lastSequence,
									op: GatewayOpcodes.Heartbeat,
								} satisfies GatewaySendPayload),
							);

							// Reset the regular heartbeat cadence
							if (this._heartbeatInterval)
								await this.ctx.storage.setAlarm(
									Date.now() + this._heartbeatInterval,
								);

							break;
						}
						case GatewayOpcodes.HeartbeatAck: {
							log.info('Received `HeartbeatAck` event');
							break;
						}
						case GatewayOpcodes.Dispatch: {
							switch (payload.t) {
								case GatewayDispatchEvents.Ready: {
									log.info('Received `Ready` event');

									this._sessionId = payload.d.session_id;
									this._resumeUrl = payload.d.resume_gateway_url;

									await this.ctx.storage.put('session', {
										createdAt: Date.now(),
										lastSequence: this._lastSequence,
										resumeUrl: this._resumeUrl,
										sessionId: this._sessionId,
									});

									break;
								}
								case GatewayDispatchEvents.Resumed: {
									log.info('Session `Resumed` event successfully');
									break;
								}
							}

							await this.onDispatch(payload as GatewayDispatchPayload);
							break;
						}
						case GatewayOpcodes.InvalidSession: {
							log.warn('Invalid session, reconnecting with new session');

							this._resumeUrl = null;
							this._sessionId = null;

							await this.ctx.storage.delete('session');

							this._socket?.close();

							break;
						}
						case GatewayOpcodes.Reconnect: {
							log.info('Server requested reconnect');

							this._socket?.close();

							break;
						}
					}
				} catch (error) {
					// Only a failed strict parse means the frame is one this listener
					// does not model. `RawGatewayPayloadSchema` models a strict subset
					// of the frames Discord sends (the subscribed intents cover all of
					// Guilds, GuildMembers and GuildPresences, and individual frames
					// vary in shape), so such a frame is expected rather than an
					// error: keep the sequence in sync and ignore it at debug. Once
					// the frame has parsed, any error comes from handling it and is
					// reported.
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

			socket.addEventListener('close', (event): void => {
				log.info('Gateway connection closed', {
					code: event.code,
					reason: event.reason,
				});
				this._socket = null;

				// Schedule reconnection after 5 seconds
				this.ctx.storage.setAlarm(Date.now() + 5_000);
			});

			socket.addEventListener('error', (event): void => {
				log.error('WebSocket error', event);
			});
		} catch (error) {
			log.error('Failed to connect to Discord Gateway', error);

			// Schedule reconnection after 10 seconds
			await this.ctx.storage.setAlarm(Date.now() + 10_000);
		}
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
