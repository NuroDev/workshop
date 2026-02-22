import { app } from '~/router';
import { scheduled } from '~/scheduled';

export default {
	fetch: app.fetch,
	scheduled: scheduled.process,
} satisfies ExportedHandler<Env>;

export { MatchTracker } from '~/durable-objects/match-tracker';
export { MatchTrackerManager } from '~/durable-objects/match-tracker-manager';
