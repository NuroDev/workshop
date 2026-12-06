import { WorkflowEntrypoint } from 'cloudflare:workers';
import type { WorkflowEvent, WorkflowStep } from 'cloudflare:workers';

import {
	dispatchTrackers,
	fetchTierEventNames,
	selectTrackableMatches,
} from '#/utils/matches.ts';

const TIER = 'vct';

const LIMIT = 3;

/**
 * Hourly match discovery, scheduled on the `MATCH_DISCOVERY` binding in `cloudflare.config.ts`.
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
