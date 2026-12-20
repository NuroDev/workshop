import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';

import { DiscordRichPresence } from '#/discord-rich-presence.ts';
import type { DiscordRichPresenceOptions } from '#/discord-rich-presence.ts';
import { Gateway } from '#/gateway.ts';
import type { GatewayHealth } from '#/gateway.ts';
import type { GatewayDispatch } from '#/schemas/discord.ts';
import type { Presence } from '#/schemas/presence.ts';

export { DiscordRichPresence } from '#/discord-rich-presence.ts';

/**
 * The bot token the test host identifies with. It is not a real token.
 */
export const TEST_TOKEN = 'test-token';

// Owned by `SwitchablePresence`, not by the package.
const GATEWAY_OFF_KEY = 'test:gateway-off';

/**
 * Hands every presence it pushes to the hook, which records it.
 */
export class HookedPresence extends DiscordRichPresence<Cloudflare.Env> {
	readonly #updates: Array<Presence> = [];

	/**
	 * Every presence the hook received, in order.
	 */
	updates(): Array<Presence> {
		return this.#updates;
	}

	protected override onPresenceUpdate(presence: Presence): void {
		this.#updates.push(presence);
	}
}

/**
 * Reads its token and its one user from differently named variables.
 */
export class RenamedTokenPresence extends DiscordRichPresence<Cloudflare.Env> {
	protected override configure(): DiscordRichPresenceOptions {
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
export class SwitchablePresence extends DiscordRichPresence<Cloudflare.Env> {
	/**
	 * Turns the gateway off from the next construction on.
	 */
	turnGatewayOff(): void {
		this.ctx.storage.kv.put(GATEWAY_OFF_KEY, true);
	}

	protected override configure(): DiscordRichPresenceOptions {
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

	async start(): Promise<void> {
		await this.#gateway.start();
	}
}

/**
 * Minimal Miniflare entrypoint hosting the test worker for `@cloudflare/vitest-plugin`
 */
export default class extends WorkerEntrypoint {
	async fetch(): Promise<Response> {
		return new Response('@nurodev/discord-rich-presence', {
			status: 200,
		});
	}

	// Stub called by `@cloudflare/vitest-plugin` during teardown to
	// introspect the entrypoint. Without it the pool emits an unhandled
	// `TypeError: The RPC receiver does not implement "inspect"` rejection.
	inspect(): void {}
}
