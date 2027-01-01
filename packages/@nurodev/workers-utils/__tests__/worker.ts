import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';

/**
 * A bare Durable Object that gives a test its own SQLite storage.
 */
export class SqliteObject extends DurableObject {}

/**
 * Minimal Miniflare entrypoint hosting the test worker for `@cloudflare/vitest-plugin`
 */
export default class extends WorkerEntrypoint {
	async fetch(): Promise<Response> {
		return new Response('@nurodev/workers-utils', {
			status: 200,
		});
	}
}
