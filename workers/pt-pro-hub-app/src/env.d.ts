/// <reference path="../worker-configuration.d.ts" />

declare module 'cloudflare:workers' {
	interface Env extends Omit<CloudflareEnv, never> {}
}
