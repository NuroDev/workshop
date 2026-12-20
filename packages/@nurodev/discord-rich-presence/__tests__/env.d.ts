import type { GatewayHost } from '#/tests/worker.ts';

declare global {
	namespace Cloudflare {
		interface Env {
			GATEWAY_HOST: DurableObjectNamespace<GatewayHost>;
		}
	}
}
