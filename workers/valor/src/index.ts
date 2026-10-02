export { MatchDiscoveryWorkflow } from '~/workflows/match-discovery';
export { MatchTrackerWorkflow } from '~/workflows/match-tracker';

// Discovery runs from the `MATCH_DISCOVERY` Workflow schedule.
// The default export has no HTTP or scheduled handlers.
export default {} satisfies ExportedHandler<Env>;
