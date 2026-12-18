import { panic, Result } from 'better-result';
import { GatewayDispatchEvents } from 'discord-api-types/v10';
import type { GatewayDispatchPayload } from 'discord-api-types/v10';

import { DiscordGateway } from '#/gateway.ts';
import type { RichPresenceData } from '#/schemas/presence.ts';
import {
	RichPresenceDispatchType,
	RichPresenceOpCodes,
	RawWebsocketPayloadSchema,
	SocketAttachmentSchema,
} from '#/schemas/websocket.ts';
import type { RichPresencePayload, SocketAttachment } from '#/schemas/websocket.ts';
import { log } from '#/utils/log.ts';
import {
	getPresenceEntry,
	getUserEntry,
	readEntry,
	writeEntry,
} from '#/utils/storage.ts';
import {
	transformGuildMemberUpdate,
	transformPresenceUpdate,
} from '#/utils/transformers.ts';

export type { RichPresenceData, RichPresenceUser } from '#/schemas/presence.ts';

/**
 * Durable Object that turns Discord Gateway presence events into `RichPresenceData`
 * snapshots and broadcasts them to subscribed client WebSockets.
 *
 * Create the class to export from a Worker with `createRichPresence`. The Gateway
 * connection is initialised in `onStartup`.
 *
 * Per-user presence data is persisted to DO storage under `presence:<userId>` and
 * re-broadcast on each `PRESENCE_UPDATE` dispatch to any client that subscribed via the
 * `Initialize` op code.
 *
 * @example
 * 	```ts
 * 	import { DiscordRichPresence } from '@nurodev/discord-rich-presence';
 *
 * 	// Extend the class directly to change its behaviour
 * 	export class RichPresence extends DiscordRichPresence<Env> {
 * 		override token = this.env.DISCORD_BOT_TOKEN;
 *
 * 		// Keep preview deployments off the production Gateway session
 * 		protected override get gatewayEnabled(): boolean {
 * 			return this.env.ENVIRONMENT === 'production';
 * 		}
 * 	}
 * 	```;
 */
export class DiscordRichPresence<E = Cloudflare.Env> extends DiscordGateway<E> {
	/**
	 * The token used to access the Discord bot user from the Discord API.
	 *
	 * @see https://discord.com/developers/applications/:application_id/bot
	 */
	public token!: string;

	/**
	 * @deprecated Do not override internal methods
	 */
	override onStartup(): void {
		// This check runs in `onStartup` because `this.token` is not set until after
		// the class is instantiated, so it cannot run in the class constructor.
		if (!this.token) panic('No or invalid bot token provided.');

		this.setToken(this.token);
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	override async onDispatch(payload: GatewayDispatchPayload): Promise<void> {
		switch (payload.t) {
			case GatewayDispatchEvents.GuildMemberUpdate: {
				const userId = payload.d.user.id;
				const data = transformGuildMemberUpdate(payload.d);
				await writeEntry(this.ctx.storage, getUserEntry(userId), data);
				log.info(`Updating metadata for user ${userId}`);
				break;
			}
			case GatewayDispatchEvents.PresenceUpdate: {
				// Transform the data to the `RichPresenceData` shape and store it
				const userId = payload.d.user.id;
				const user = await readEntry(this.ctx.storage, getUserEntry(userId));
				const data = await transformPresenceUpdate(payload.d, user);
				await writeEntry(this.ctx.storage, getPresenceEntry(userId), data);

				const broadcastCount = this._broadcastPresence(userId, data);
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
	 * Returns `null` if the user has never produced a `PRESENCE_UPDATE`.
	 *
	 * @param id The unique ID of the Discord user
	 * @returns The stored presence, or `null`
	 */
	public async getPresence(id: string): Promise<RichPresenceData | null> {
		const data = await readEntry(this.ctx.storage, getPresenceEntry(id));
		if (!data) {
			log.warn('Invalid user presence data retrieved from storage', {
				data: null,
				userId: id,
			});
			return null;
		}

		return data;
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	public override fetch(request: Request): Response {
		const url = new URL(request.url);

		if (
			request.headers.get('Upgrade') !== 'websocket' ||
			url.pathname !== '/socket'
		) {
			return Response.json(this.gatewayHealth);
		}

		const { 0: client, 1: server } = new WebSocketPair();

		this.ctx.acceptWebSocket(server);

		server.serializeAttachment({
			connectedAt: Date.now(),
			connectionId: crypto.randomUUID(),
		} satisfies SocketAttachment);

		server.send(
			JSON.stringify({
				d: { heartbeatInterval: 30_000 },
				op: RichPresenceOpCodes.Hello,
			} satisfies RichPresencePayload),
		);

		log.info('Client WebSocket connection established');

		return new Response(null, {
			status: 101,
			webSocket: client,
		});
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	public override async webSocketMessage(
		ws: WebSocket,
		message: string | ArrayBuffer,
	): Promise<void> {
		if (typeof message !== 'string') {
			log.warn('Invalid WebSocket message received', message);
			return;
		}

		const handled = await Result.tryPromise(async () =>
			this._handleClientMessage(ws, message),
		);
		if (handled.isOk()) return;

		log.error('Error handling client WebSocket message', handled.error);
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	public override webSocketClose(ws: WebSocket, code: number, reason: string): void {
		ws.close(code, reason);
	}

	/**
	 * @deprecated Do not override internal methods
	 */
	public override webSocketError(ws: WebSocket, error: unknown): void {
		log.error('Client WebSocket error', error);
		ws.close(1_011, 'Internal error');
	}

	/**
	 * Sends a presence update to every client subscribed to the user.
	 *
	 * @returns The number of clients the update was sent to
	 */
	private _broadcastPresence(userId: string, data: RichPresenceData): number {
		const message = JSON.stringify({
			d: data,
			op: RichPresenceOpCodes.Dispatch,
			t: GatewayDispatchEvents.PresenceUpdate,
		} satisfies RichPresencePayload);

		let broadcastCount = 0;
		for (const ws of this.ctx.getWebSockets()) {
			const sent = Result.try((): boolean => {
				const attachment = SocketAttachmentSchema.parse(
					ws.deserializeAttachment(),
				);
				if (attachment.subscribedUserId !== userId) return false;

				ws.send(message);
				return true;
			});

			sent.match({
				err: (error): void => {
					log.error('Error broadcasting to client', error);
				},
				ok: (isSent): void => {
					if (isSent) broadcastCount++;
				},
			});
		}

		return broadcastCount;
	}

	private async _handleClientMessage(ws: WebSocket, message: string): Promise<void> {
		const payload = await RawWebsocketPayloadSchema.safeParseAsync(message);
		const socket = SocketAttachmentSchema.safeParse(ws.deserializeAttachment());
		if (!payload.success || !socket.success) {
			log.error('Invalid client WebSocket message', payload.error ?? socket.error);
			return;
		}

		const { data } = payload;
		const { data: attachment } = socket;

		switch (data.op) {
			case RichPresenceOpCodes.Initialize: {
				const { subscribeToUserId: userId } = data.d;

				ws.serializeAttachment({
					connectedAt: attachment.connectedAt,
					connectionId: attachment.connectionId,
					subscribedUserId: userId,
				} satisfies SocketAttachment);

				log.info(
					`Client ${attachment.connectionId} subscribed to user ${userId}`,
				);

				const presence = await readEntry(
					this.ctx.storage,
					getPresenceEntry(userId),
				);
				ws.send(
					JSON.stringify({
						d: presence ?? null,
						op: RichPresenceOpCodes.Dispatch,
						t: RichPresenceDispatchType.InitState,
					} satisfies RichPresencePayload),
				);
				break;
			}
			case RichPresenceOpCodes.Heartbeat: {
				ws.send(
					JSON.stringify({
						op: RichPresenceOpCodes.Heartbeat,
					} satisfies RichPresencePayload),
				);
				break;
			}
			default: {
				break;
			}
		}
	}
}

export interface RichPresenceOptions {
	/**
	 * The token of the Discord bot the Durable Object connects to the Gateway as.
	 *
	 * @see https://discord.com/developers/applications/:application_id/bot
	 */
	token: string;
}

/**
 * Creates the Durable Object class that serves Discord rich presence. Export the class
 * from the Worker, and bind it as a Durable Object.
 *
 * @example
 * 	```ts
 * 	import { createRichPresence } from '@nurodev/discord-rich-presence';
 * 	import { env } from 'cloudflare:workers';
 *
 * 	export const RichPresence = createRichPresence({
 * 		token: env.DISCORD_BOT_TOKEN,
 * 	});
 * 	```;
 *
 * @template E - The environment bindings type (defaults to `Cloudflare.Env`)
 * @param options The bot token
 * @returns A class that extends `DiscordRichPresence`
 */
export function createRichPresence<E = Cloudflare.Env>(
	options: RichPresenceOptions,
): typeof DiscordRichPresence<E> {
	return class extends DiscordRichPresence<E> {
		override token = options.token;
	};
}
