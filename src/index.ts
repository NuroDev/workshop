import { app } from '~/router';
import { scheduled } from '~/scheduled';

export default {
	fetch: app.fetch,
	scheduled: scheduled.process,
} satisfies ExportedHandler<Env>;

export { MatchTrackerWorkflow } from '~/workflows/match-tracker.workflow';
