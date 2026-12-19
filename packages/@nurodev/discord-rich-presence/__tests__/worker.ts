import { WorkerEntrypoint } from 'cloudflare:workers';

import { createRichPresence } from '#/index.ts';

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

	inspect(): void {}
}
