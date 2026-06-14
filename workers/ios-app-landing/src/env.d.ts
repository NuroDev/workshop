/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

import type { Runtime as CloudflareRuntime } from '@astrojs/cloudflare';

declare global {
	type Runtime = CloudflareRuntime<Env>;

	namespace App {
		interface Locals extends Runtime {}
	}
}
