import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';

import { Gateway } from '#/gateway.ts';
import type { GatewayHealth } from '#/gateway.ts';
import type { GatewayDispatch } from '#/schemas/discord.ts';

/**
 * The bot token the test host identifies with. It is not a real token.
 */
export const TEST_TOKEN = 'test-token';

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
