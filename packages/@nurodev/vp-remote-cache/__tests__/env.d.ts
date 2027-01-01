import type worker from '#/index.ts';

declare global {
	namespace Cloudflare {
		interface Env {
			ARTIFACTS: R2Bucket;
			CACHE_TOKEN: string;
			INDEX: D1Database;
			TEST_MIGRATIONS: Array<{ name: string; queries: Array<string> }>;
		}

		interface GlobalProps {
			mainModule: {
				default: typeof worker;
			};
		}
	}
}
