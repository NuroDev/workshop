import { GatewayDispatchEvents } from 'discord-api-types/v10';
import type { GatewayDispatchPayload } from 'discord-api-types/v10';

import { DiscordGatewayListener } from '#/listener.ts';
import type { DoraPresenceData, DoraUser } from '#/schemas/dora.ts';
import { ListenerDispatchType, RawWebsocketPayloadSchema } from '#/schemas/websocket.ts';
import { log } from '#/utils/log.ts';
import {
	transformGuildMemberUpdateToDoraUser,
	transformPresenceUpdateToDora,
} from '#/utils/transformers.ts';
import { ListenerOpCodes } from '#/websockets.ts';
import type { ListenerPayload } from '#/websockets.ts';

export type { DoraPresenceData } from '#/schemas/dora.ts';

const STORAGE_KEY_PREFIX = 'presence:dora:';

interface SocketAttachment {
	connectedAt: number;
	connectionId: string;
	subscribedUserId?: string;
}

/**
 * Durable Object that bridges Discord Gateway presence events into the
 * "Dora" shape and broadcasts updates to subscribed client WebSockets.
 *
 * Extend this class to wire it up as a DO export. Set `token` after
 * instantiation (the Gateway connection is initialised in `onStartup`).
 *
 * Per-user presence data is persisted to DO storage under
 * `presence:dora:<userId>` and re-broadcast on each `PRESENCE_UPDATE`
 * dispatch to any client that subscribed via the `Initialize` op code.
 */
export class DoraListener<E = Cloudflare.Env> extends DiscordGatewayListener<E> {
	/**
	 * The token used to access the Discord bot user from the Discord API.
	 *
	 * @see https://discord.com/developers/applications/:application_id/bot
	 */
	public token!: string;

	/**
	 * @deprecated Do not override internal methods
	 */
	override async onStartup(): Promise<void> {
		// This check runs in `onStartup` because `this.token` is not set until after
		// the class is instantiated, so it cannot run in the class constructor.
		if (!this.token) throw new Error('No or invalid bot token provided.');

		this.setToken(this.token);
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	override async onDispatch(payload: GatewayDispatchPayload): Promise<void> {
		switch (payload.t) {
			case GatewayDispatchEvents.GuildMemberUpdate: {
				const userId = payload.d.user.id;
				const data = transformGuildMemberUpdateToDoraUser(payload.d);
				await this.ctx.storage.put(`user:${userId}`, data);
				log.info(`Updating metadata for user ${userId}`);
				break;
			}
			case GatewayDispatchEvents.PresenceUpdate: {
				// Transform the data to the Dora structure and store it in KV
				const userId = payload.d.user.id;
				const user = await this.ctx.storage.get<DoraUser>(`user:${userId}`);
				const data = await transformPresenceUpdateToDora(payload.d, user);
				await this.ctx.storage.put(`${STORAGE_KEY_PREFIX}${userId}`, data);

				// Broadcast the new presence data to all websocket clients
				const message = JSON.stringify({
					d: data,
					op: ListenerOpCodes.Dispatch,
					t: GatewayDispatchEvents.PresenceUpdate,
				} satisfies ListenerPayload);

				let broadcastCount = 0;
				const sockets = this.ctx.getWebSockets();
				for (const ws of sockets) {
					try {
						const attachment = ws.deserializeAttachment() as SocketAttachment;

						// Check if this connection is subscribed to this user
						if (attachment.subscribedUserId === userId) {
							ws.send(message);
							broadcastCount++;
						}
					} catch (error) {
						log.error('Error broadcasting to client', error);
					}
				}

				log.info(
					`Broadcasted presence update for user ${userId} to ${broadcastCount} client(s)`,
				);
				break;
			}
			default: {
				break;
			}
		}
	}

	/**
	 * Read the most recently stored presence snapshot for a Discord user.
	 *
	 * Returns `null` if the user has never produced a `PRESENCE_UPDATE`
	 * (or if the stored value is missing or invalid).
	 *
	 * @param id - The unique ID of the Discord user
	 */
	public async getPresence(id: string): Promise<DoraPresenceData | null> {
		const data = await this.ctx.storage.get<DoraPresenceData | null>(
			`${STORAGE_KEY_PREFIX}${id}`,
		);
		if (!data) {
			log.warn('Invalid user presence data retrieved from storage', {
				data: data ?? null,
				userId: id,
			});
			return null;
		}

		return data;
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	public fetch(request: Request): Response {
		const url = new URL(request.url);

		if (
			request.headers.get('Upgrade') === 'websocket' &&
			url.pathname === '/socket'
		) {
			const { 0: client, 1: server } = new WebSocketPair();

			this.ctx.acceptWebSocket(server);

			server.serializeAttachment({
				connectedAt: Date.now(),
				connectionId: crypto.randomUUID(),
				subscribedUserIds: null,
			});

			server.send(
				JSON.stringify({
					d: { heartbeatInterval: 30_000 },
					op: ListenerOpCodes.Hello,
				} satisfies ListenerPayload),
			);

			log.info('Client WebSocket connection established');

			return new Response(null, {
				status: 101,
				webSocket: client,
			});
		}

		return Response.json(this.gatewayHealth);
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	public async webSocketMessage(
		ws: WebSocket,
		message: string | ArrayBuffer,
	): Promise<void> {
		if (typeof message !== 'string')
			return log.warn('Invalid WebSocket message received', message);

		try {
			const data = await RawWebsocketPayloadSchema.parseAsync(message);
			const attachment = ws.deserializeAttachment() as SocketAttachment;

			switch (data.op) {
				case ListenerOpCodes.Initialize: {
					const { subscribeToUserId: userId } = data.d;

					// Update attachment with subscribed users
					attachment.subscribedUserId = userId;
					ws.serializeAttachment(attachment);

					log.info(
						`Client ${attachment.connectionId} subscribed to ${userId.length} user(s)`,
					);

					const presence = await this.ctx.storage.get(
						`${STORAGE_KEY_PREFIX}${userId}`,
					);
					ws.send(
						JSON.stringify({
							d: presence || null,
							op: ListenerOpCodes.Dispatch,
							t: ListenerDispatchType.InitState,
						} satisfies ListenerPayload),
					);
					break;
				}
				case ListenerOpCodes.Heartbeat: {
					ws.send(
						JSON.stringify({
							op: ListenerOpCodes.Heartbeat,
						} satisfies ListenerPayload),
					);
					break;
				}
				default: {
					break;
				}
			}
		} catch (error) {
			log.error('Error handling client WebSocket message', error);
		}
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	public webSocketClose(ws: WebSocket, code: number, reason: string): void {
		ws.close(code, reason);
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	public webSocketError(ws: WebSocket, error: unknown): void {
		log.error('Client WebSocket error', error);
		ws.close(1011, 'Internal error');
	}
}
