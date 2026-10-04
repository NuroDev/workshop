export { MatchDiscoveryWorkflow } from '#workflows/match-discovery';
export { MatchTrackerWorkflow } from '#workflows/match-tracker';

// Discovery runs from the `MATCH_DISCOVERY` Workflow schedule.
export default {
	fetch: () => new Response('Not Found', { status: 404 }),
} satisfies ExportedHandler<Env>;
