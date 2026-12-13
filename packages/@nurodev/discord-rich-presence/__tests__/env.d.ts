import type { TestRichPresence } from '#/tests/worker.ts';

declare global {
	namespace Cloudflare {
		interface Env {
			PRESENCE: DurableObjectNamespace<TestRichPresence>;
		}
	}
}
