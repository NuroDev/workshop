import type { Sandbox } from '@cloudflare/sandbox';

import type { FactoryObject } from './coordinator';

declare global {
	// Flue's generated JavaScript entrypoint cannot expose its RPC types to Wrangler.
	interface Env extends Omit<Cloudflare.Env, 'FLUE_FACTORY_AGENT' | 'SANDBOX'> {
		FLUE_FACTORY_AGENT: DurableObjectNamespace<FactoryObject>;
		SANDBOX: DurableObjectNamespace<Sandbox>;
	}
}
