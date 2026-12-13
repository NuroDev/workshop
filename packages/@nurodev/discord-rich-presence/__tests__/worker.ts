import { WorkerEntrypoint } from 'cloudflare:workers';

import { createRichPresence } from '#/index.ts';

/**
 * Rich presence Durable Object the tests reach through the `PRESENCE` binding
 */
export const TestRichPresence = createRichPresence({
	token: 'test-token',
});

export type TestRichPresence = InstanceType<typeof TestRichPresence>;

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
