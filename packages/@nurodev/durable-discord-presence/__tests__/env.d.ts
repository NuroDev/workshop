import type { DurableDiscordPresence } from '#/durable-discord-presence.ts';
import type {
	GatewayHost,
	GatewayOffPresence,
	HookedPresence,
	RejectingPresence,
	RenamedTokenPresence,
	SwitchablePresence,
} from '#/tests/worker.ts';

declare global {
	namespace Cloudflare {
		interface Env {
			DISCORD_BOT_TOKEN: string;
			DURABLE_DISCORD_PRESENCE: DurableObjectNamespace<DurableDiscordPresence>;
			DISCORD_USER_IDS: string;
			GATEWAY_HOST: DurableObjectNamespace<GatewayHost>;
			GATEWAY_OFF_PRESENCE: DurableObjectNamespace<GatewayOffPresence>;
			HOOKED_PRESENCE: DurableObjectNamespace<HookedPresence>;
			PRESENCE_BOT_TOKEN: string;
			PRESENCE_USER_ID: string;
			REJECTING_PRESENCE: DurableObjectNamespace<RejectingPresence>;
			RENAMED_TOKEN_PRESENCE: DurableObjectNamespace<RenamedTokenPresence>;
			SWITCHABLE_PRESENCE: DurableObjectNamespace<SwitchablePresence>;
		}
	}
}
