import { WorkerEntrypoint } from 'cloudflare:workers';

/**
 * Minimal Miniflare entrypoint hosting the test worker for vitest-pool-workers
 */
export default class extends WorkerEntrypoint {
	async fetch(): Promise<Response> {
		return new Response('worker-utils-test', { status: 200 });
	}

	// Stub called by `@cloudflare/vitest-pool-workers` during teardown to
	// introspect the entrypoint. Without it the pool emits an unhandled
	// `TypeError: The RPC receiver does not implement "inspect"` rejection.
	inspect(): void {}
}
