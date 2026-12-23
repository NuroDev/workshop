import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';

import { DurableDiscordPresence } from '#/durable-discord-presence.ts';
import type { DurableDiscordPresenceOptions } from '#/durable-discord-presence.ts';
import { Gateway } from '#/gateway.ts';
import type { GatewayHealth } from '#/gateway.ts';
import type { GatewayDispatch } from '#/schemas/discord.schema.ts';
import type { Presence } from '#/schemas/presence.schema.ts';

export { DurableDiscordPresence } from '#/durable-discord-presence.ts';

export const TEST_TOKEN = 'test-token';

export const HOOK_REJECTION_MESSAGE = 'The first `onPresenceUpdate` rejected';

const GATEWAY_OFF_KEY = 'test:gateway-off';

/**
 * Configured from its variables by the default `configure`, with
 * `DISCORD_GATEWAY_ENABLED` set to `'false'` for this object only.
 */
export class GatewayOffPresence extends DurableDiscordPresence {
	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, {
			...env,
			DISCORD_GATEWAY_ENABLED: 'false',
		});
	}
}

/**
 * Hands every presence it pushes to the hook, which records it.
 */
export class HookedPresence extends DurableDiscordPresence<Cloudflare.Env> {
	readonly #updates: Array<Presence> = [];

	updates(): Array<Presence> {
		return this.#updates;
	}

	protected override onPresenceUpdate(presence: Presence): void {
		this.#updates.push(presence);
	}
}

/**
 * Hands every presence it pushes to the hook, which records it, and rejects the first.
 */
export class RejectingPresence extends DurableDiscordPresence<Cloudflare.Env> {
	readonly #updates: Array<Presence> = [];

	updates(): Array<Presence> {
		return this.#updates;
	}

	protected override async onPresenceUpdate(presence: Presence): Promise<void> {
		this.#updates.push(presence);
		if (this.#updates.length > 1) return;

		await Promise.reject(new Error(HOOK_REJECTION_MESSAGE));
	}
}

/**
 * Reads its token and its one user from differently named variables.
 */
export class RenamedTokenPresence extends DurableDiscordPresence<Cloudflare.Env> {
	protected override configure(): DurableDiscordPresenceOptions {
		return {
			token: this.env.PRESENCE_BOT_TOKEN,
			userIds: [this.env.PRESENCE_USER_ID],
		};
	}
}

/**
 * Configured from its variables, with the gateway turned off from the first construction
 * after {@link SwitchablePresence.turnGatewayOff}, as a deploy that changes the
 * configuration would.
 */
export class SwitchablePresence extends DurableDiscordPresence<Cloudflare.Env> {
	turnGatewayOff(): void {
		this.ctx.storage.kv.put(GATEWAY_OFF_KEY, true);
	}

	protected override configure(): DurableDiscordPresenceOptions {
		return {
			...super.configure(),
			gatewayEnabled: this.ctx.storage.kv.get(GATEWAY_OFF_KEY) === undefined,
		};
	}
}

/**
 * A bare Durable Object that owns a {@link Gateway}, as the package's own Durable Object
 * will, so tests reach the gateway through its public surface only.
 */
export class GatewayHost extends DurableObject {
	readonly #dispatches: Array<GatewayDispatch> = [];

	readonly #gateway = new Gateway({
		context: this.ctx,
		onDispatch: (payload): void => {
			this.#dispatches.push(payload);
		},
		token: () => TEST_TOKEN,
	});

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		void this.#gateway.start();
	}

	async alarm(info?: AlarmInvocationInfo): Promise<void> {
		await this.#gateway.alarm(info);
	}

	dispatches(): Array<GatewayDispatch> {
		return this.#dispatches;
	}

	health(): GatewayHealth {
		return this.#gateway.health;
	}

	async reconnect(): Promise<void> {
		await this.#gateway.reconnect();
	}

	async start(): Promise<void> {
		await this.#gateway.start();
	}
}

/**
 * Minimal Miniflare entrypoint hosting the test worker for `@cloudflare/vitest-plugin`
 */
export default class extends WorkerEntrypoint {
	async fetch(): Promise<Response> {
		return new Response('@nurodev/durable-discord-presence', {
			status: 200,
		});
	}
}
