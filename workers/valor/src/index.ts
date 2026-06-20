export { MatchDiscoveryWorkflow } from '~/workflows/match-discovery';
export { MatchTrackerWorkflow } from '~/workflows/match-tracker';

// valor has no HTTP or scheduled handlers — discovery runs from the
// `MATCH_DISCOVERY` workflow's cron `schedules`. An empty default export keeps
// wrangler building the worker in module format (required for the Workflow class exports);
// without it, wrangler falls back to service-worker format.
export default {} satisfies ExportedHandler<Env>;
