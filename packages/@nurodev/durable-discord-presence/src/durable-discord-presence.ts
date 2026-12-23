import { panic } from 'better-result';
import { DurableObject } from 'cloudflare:workers';

import { Gateway } from '#/gateway.ts';
import type { GatewayHealth } from '#/gateway.ts';
import {
	GuildMemberUpdateDataSchema,
	PresenceUpdateDataSchema,
} from '#/schemas/discord.schema.ts';
import type {
	GatewayDispatch,
	GuildCreateData,
	GuildMemberUpdateData,
	PresenceUpdateData,
} from '#/schemas/discord.schema.ts';
import { DurableDiscordPresenceEnvSchema } from '#/schemas/env.schema.ts';
import type { DurableDiscordPresenceEnv } from '#/schemas/env.schema.ts';
import { PresenceSchema, PresenceUserSchema } from '#/schemas/presence.schema.ts';
import type { Presence } from '#/schemas/presence.schema.ts';
import { createPresenceSocket } from '#/socket.ts';
import type { PresenceSocket } from '#/socket.ts';
import { GatewayDispatchEvents } from '#/utils/discord-enums.ts';
import {
	transformGuildMemberUpdate,
	transformPresenceUpdate,
} from '#/utils/transformers.ts';

const PRESENCE_KEY_PREFIX = 'durable-discord-presence:presence:';
const PROFILE_KEY_PREFIX = 'durable-discord-presence:profile:';

const DISABLED_HEALTH = {
	connected: false,
	lastClose: null,
	lastSequence: null,
	sessionId: null,
	status: 'disconnected',
} as const satisfies GatewayHealth;

function offlinePresenceUpdate(userId: string): PresenceUpdateData {
	return {
		activities: [],
		client_status: {},
		status: 'offline',
		user: {
			id: userId,
		},
	};
}

/**
 * How a {@link DurableDiscordPresence} is configured.
 */
export interface DurableDiscordPresenceOptions {
	/**
	 * Whether the object holds a Discord Gateway session. Defaults to `true`. With
	 * `false` it serves stored snapshots without connecting, such as in a preview
	 * deployment that shares the production bot token.
	 */
	gatewayEnabled?: boolean;
	/**
	 * The token of the Discord bot the gateway identifies as.
	 */
	token: string;
	/**
	 * The only Discord users whose presence is transformed, stored, and served. At least
	 * one.
	 */
	userIds: ReadonlyArray<string>;
}

/**
 * A Durable Object that holds a Discord Gateway session, keeps the latest presence of
 * each tracked user, and serves it over RPC, HTTP, and WebSockets.
 *
 * Export it from a Worker as a SQLite-backed Durable Object. It reads its configuration
 * from the `DISCORD_BOT_TOKEN`, `DISCORD_USER_IDS`, and optional
 * `DISCORD_GATEWAY_ENABLED` variables, and fails to construct when a required one is
 * missing or any is invalid. To configure it any other way, subclass it and override
 * {@link DurableDiscordPresence.configure}. The constructor reads the options before the
 * fields of a subclass exist, so override `configure`, not class fields.
 *
 * ```ts
 * export class Presence extends DurableDiscordPresence<Env> {
 * 	protected override configure(): DurableDiscordPresenceOptions {
 * 		return {
 * 			gatewayEnabled: this.env.ENVIRONMENT === 'production',
 * 			token: this.env.BOT_TOKEN,
 * 			userIds: [this.env.DISCORD_USER_ID],
 * 		};
 * 	}
 * }
 * ```
 */
export class DurableDiscordPresence<
	Env = DurableDiscordPresenceEnv,
> extends DurableObject<Env> {
	readonly #gateway: Gateway | null;
	readonly #revisions = new Map<string, number>();
	// Any socket routes a connection's frames to the socket of the connection's channel.
	readonly #router: PresenceSocket | undefined;
	readonly #sockets: ReadonlyMap<string, PresenceSocket>;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);

		const options = this.configure();
		this.#sockets = new Map(
			options.userIds.map((userId) => [
				userId,
				createPresenceSocket(ctx, userId, () => this.getPresence(userId)),
			]),
		);
		[this.#router] = this.#sockets.values();

		this.#gateway =
			options.gatewayEnabled === false
				? null
				: new Gateway({
						context: ctx,
						onDispatch: async (payload) => this.#onDispatch(payload),
						token: () => options.token,
					});
		void this.#gateway?.start();
	}

	/**
	 * Decides the object's configuration, once, in its constructor. By default it reads
	 * the `DISCORD_BOT_TOKEN` and `DISCORD_USER_IDS` variables, and panics when either is
	 * missing or empty, so the object fails to construct rather than run half configured.
	 * The optional `DISCORD_GATEWAY_ENABLED` turns the gateway off with `'false'`, and
	 * panics with any value other than `'true'` or `'false'`. Override it to configure
	 * the object any other way.
	 */
	protected configure(): DurableDiscordPresenceOptions {
		const parsed = DurableDiscordPresenceEnvSchema.safeParse(this.env);
		if (!parsed.success) {
			panic(
				`DurableDiscordPresence could not read its configuration: ${parsed.error.message}`,
				parsed.error,
			);
		}

		return parsed.data;
	}

	/**
	 * Runs after an update is stored and pushed to the user's subscribers. An update is a
	 * `PRESENCE_UPDATE`, or a presence a guild reports when the gateway connects afresh.
	 * A tracked member the guild lists without a presence is reported offline. Does
	 * nothing by default. A rejection is not caught, so the runtime logs it.
	 *
	 * @param presence The presence that was pushed
	 */
	protected onPresenceUpdate(_presence: Presence): void | Promise<void> {}

	/**
	 * Serves the user named by the last path segment of the URL, so a Worker can forward
	 * a request from any route, such as `/presence/:userId`. A WebSocket upgrade
	 * subscribes to the user's updates, and a `GET` returns the stored snapshot as JSON,
	 * or `null` before the first. An untracked user is `404`, and any other method is
	 * `405`.
	 */
	// oxlint-disable-next-line nurodev/cloudflare/durable-objects/prefer-rpc -- The user's `DurabilitySocket` accepts the upgrade with `acceptWebSocket()`, which the rule cannot see.
	async fetch(request: Request): Promise<Response> {
		const { pathname } = new URL(request.url);
		const userId = pathname.slice(pathname.lastIndexOf('/') + 1);
		const socket = this.#sockets.get(userId);
		if (socket === undefined) {
			return new Response(null, {
				status: 404,
			});
		}

		if (request.method !== 'GET') {
			return new Response(null, {
				headers: {
					Allow: 'GET',
				},
				status: 405,
			});
		}

		if (request.headers.get('Upgrade') !== null) {
			return socket.fetch(request);
		}

		return Response.json(this.getPresence(userId));
	}

	async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
		await this.#router?.webSocketMessage(ws, message);
	}

	webSocketClose(ws: WebSocket): void {
		this.#router?.webSocketClose(ws);
	}

	/**
	 * Runs the gateway's due alarms. A subclass that overrides it must call it.
	 */
	async alarm(info?: AlarmInvocationInfo): Promise<void> {
		await this.#gateway?.alarm(info);
	}

	/**
	 * The stored presence of a tracked user, or `null` for an untracked user, before the
	 * user's first update, or when the stored value is no longer valid.
	 *
	 * @param userId The Discord user ID
	 */
	getPresence(userId: string): Presence | null {
		if (!this.#sockets.has(userId)) return null;

		const stored = this.ctx.storage.kv.get(`${PRESENCE_KEY_PREFIX}${userId}`);
		return PresenceSchema.safeParse(stored).data ?? null;
	}

	/**
	 * A snapshot of the gateway connection. It includes the session ID, so the object
	 * serves it over RPC only. The provided Worker serves it without the session ID.
	 */
	getHealth(): GatewayHealth {
		return this.#gateway?.health ?? DISABLED_HEALTH;
	}

	/**
	 * Connects the gateway now. It skips the wait of a stored retry, such as the hour
	 * after Discord rejects the token, so a fixed token or intent takes effect at once.
	 * While connected, it reconnects and resumes the session. Does nothing while a
	 * connect is in flight, or when the gateway is disabled. It is served over RPC only.
	 */
	async reconnect(): Promise<void> {
		await this.#gateway?.reconnect();
	}

	async #onDispatch(payload: GatewayDispatch): Promise<void> {
		switch (payload.t) {
			case GatewayDispatchEvents.GuildCreate: {
				await this.#seedGuild(payload.d);
				return;
			}
			case GatewayDispatchEvents.GuildMemberUpdate: {
				if (!this.#sockets.has(payload.d.user.id)) return;

				this.#storeProfile(payload.d);
				return;
			}
			case GatewayDispatchEvents.PresenceUpdate: {
				await this.#updatePresence(payload.d);
			}
		}
	}

	async #seedGuild({ members, presences }: GuildCreateData): Promise<void> {
		const updates = new Array<{ data: PresenceUpdateData; socket: PresenceSocket }>();
		for (const [userId, socket] of this.#sockets) {
			const member = members.find((entry) => entry.user.id === userId);
			const presence = presences.find((entry) => entry.user.id === userId);

			if (member !== undefined) {
				const profile = GuildMemberUpdateDataSchema.safeParse(member);
				if (profile.success) this.#storeProfile(profile.data);
			}

			// Discord lists a presence for every member who is not offline. A large guild
			// also omits its offline members, so a user in neither list keeps their stored
			// presence.
			if (presence === undefined) {
				if (member !== undefined) {
					updates.push({
						data: offlinePresenceUpdate(userId),
						socket,
					});
				}
				continue;
			}

			const parsed = PresenceUpdateDataSchema.safeParse(presence);
			if (parsed.success)
				updates.push({
					data: parsed.data,
					socket,
				});
		}

		const claimed = updates.map(({ data, socket }) => ({
			data,
			isLatest: this.#beginUpdate(data.user.id),
			socket,
		}));
		await Promise.all(
			claimed.map(async ({ data, isLatest, socket }) =>
				this.#applyPresence(socket, data, isLatest),
			),
		);
	}

	#storeProfile(data: GuildMemberUpdateData): void {
		this.ctx.storage.kv.put(
			`${PROFILE_KEY_PREFIX}${data.user.id}`,
			transformGuildMemberUpdate(data),
		);
	}

	async #updatePresence(data: PresenceUpdateData): Promise<void> {
		const socket = this.#sockets.get(data.user.id);
		if (socket === undefined) return;

		await this.#applyPresence(socket, data, this.#beginUpdate(data.user.id));
	}

	async #applyPresence(
		socket: PresenceSocket,
		data: PresenceUpdateData,
		isLatest: () => boolean,
	): Promise<void> {
		const userId = data.user.id;
		const profile = PresenceUserSchema.safeParse(
			this.ctx.storage.kv.get(`${PROFILE_KEY_PREFIX}${userId}`),
		).data;
		const presence = await transformPresenceUpdate(data, profile);
		if (!isLatest()) return;

		this.ctx.storage.kv.put(`${PRESENCE_KEY_PREFIX}${userId}`, presence);
		socket.presence(presence);
		await this.onPresenceUpdate(presence);
	}

	#beginUpdate(userId: string): () => boolean {
		const revision = (this.#revisions.get(userId) ?? 0) + 1;
		this.#revisions.set(userId, revision);
		return () => this.#revisions.get(userId) === revision;
	}
}
