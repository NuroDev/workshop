/// <reference types="@cloudflare/vitest-pool-workers/types" />

declare namespace Cloudflare {
	interface Env {
		TEST_MIGRATIONS: Array<D1Migration>;
	}
}

declare module '*.html?raw' {
	const content: string;
	export default content;
}
