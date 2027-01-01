import type { SqliteObject } from '#/tests/worker.ts';

declare global {
	namespace Cloudflare {
		interface Env {
			MY_QUEUE: Queue;
			SQLITE_OBJECT: DurableObjectNamespace<SqliteObject>;
		}
	}
}
