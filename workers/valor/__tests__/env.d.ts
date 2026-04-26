/// <reference types="@cloudflare/vitest-pool-workers/types" />

declare module '*.html?raw' {
	const content: string;
	export default content;
}
