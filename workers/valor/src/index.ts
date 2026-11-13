export { MatchDiscoveryWorkflow } from './workflows/match-discovery.workflow';
export { MatchTrackerWorkflow } from './workflows/match-tracker.workflow';

// Discovery runs from the `MATCH_DISCOVERY` Workflow schedule.
export default {
	fetch: () => new Response('Not Found', { status: 404 }),
} satisfies ExportedHandler<Env>;
