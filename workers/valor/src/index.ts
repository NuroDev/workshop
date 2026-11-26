export { MatchDiscoveryWorkflow } from './workflows/match-discovery.workflow';
export { MatchTrackerWorkflow } from './workflows/match-tracker.workflow';

export default {
	fetch: () => new Response('Not Found', { status: 404 }),
} satisfies ExportedHandler<Env>;
