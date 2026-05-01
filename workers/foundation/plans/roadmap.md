# Roadmap

## Now

_(none captured yet — add as work begins)_

## Next

_(none captured yet — add as work is queued)_

## Later

- Wire `ApiWorker` (`src/api.ts`) into a real `services` binding or fan it out
  beyond the in-process `/api/v1/*` mount once external consumers exist.
- Register cron triggers via the existing `ScheduleController` in
  `src/scheduled.ts` (currently a no-op — no entries in
  `wrangler.jsonc → triggers.crons`).

## Open questions

- Should R2 export-zip lifecycle be enforced via code (sweep job) instead of
  relying on the dashboard-configured rule? Today the app does not sweep
  `exports/` objects; missing the dashboard rule leaks objects indefinitely.
- TanStack Start imports (`#tanstack-router-entry`, etc.) currently need
  manual aliasing in `vitest.config.ts` (see comment in that file). Track
  whether upstream resolves this so the workaround can be removed.
- No KV / Queues / Durable Objects in use — confirm whether session storage,
  rate limiting, or background fan-out should move off D1 in the future.
