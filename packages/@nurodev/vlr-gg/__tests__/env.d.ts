import type { ValorantWorkflowParams } from '#/workflows.ts';

declare global {
	namespace Cloudflare {
		interface Env {
			QUIET_TRACKER: Workflow<ValorantWorkflowParams>;
			TRACKER: Workflow<ValorantWorkflowParams>;
			VLR_LIVE: string;
		}
	}
}
