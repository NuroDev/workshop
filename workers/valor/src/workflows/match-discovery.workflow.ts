import { WorkflowEntrypoint } from 'cloudflare:workers';
import type { WorkflowEvent, WorkflowStep } from 'cloudflare:workers';

import {
	dispatchTrackers,
	fetchTierEventNames,
	selectTrackableMatches,
} from '#/utils/matches.ts';

/**
 * VLR.gg event tier discovery is scoped to a single competitive tier.
 */
const TIER = 'vct';

/**
 * Maximum number of trackers to dispatch per discovery run
 */
const LIMIT = 3;

/**
 * Hourly match discovery, triggered by the `schedules` cron on the
 * `MATCH_DISCOVERY` binding (see `cloudflare.config.ts`).
 *
 * Each step retries independently, so a transient VLR.gg outage no longer
 * drops the whole run.
 */
export class MatchDiscoveryWorkflow extends WorkflowEntrypoint<Env> {
	async run(_event: WorkflowEvent<unknown>, step: WorkflowStep): Promise<void> {
		const eventNames = await step.do('fetch-event-names', () =>
			fetchTierEventNames(TIER),
		);

		const targets = await step.do('select-matches', () =>
			selectTrackableMatches(eventNames, LIMIT),
		);

		await step.do('dispatch-trackers', () => dispatchTrackers(targets, TIER));
	}
}
