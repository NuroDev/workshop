/// <reference path="../.astro/types.d.ts" />
/// <reference path="../.cloudflare/types/index.d.ts" />
/// <reference types="astro/client" />

import type { Runtime as CloudflareRuntime } from '@astrojs/cloudflare';
import type { Dora } from '~/durable-objects/dora';
import type { Universe } from '~/durable-objects/universe';

declare global {
	type Runtime = CloudflareRuntime<Env>;

	namespace Cloudflare {
		interface Env {
			DORA: DurableObjectNamespace<Dora>;
			DORA_DISCORD_BOT_TOKEN: string;
			UNIVERSE: DurableObjectNamespace<Universe>;
		}
	}

	namespace App {
		interface Locals extends Runtime {}
	}
}
