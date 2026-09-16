# Secretary Worker

- Keep both Workflow classes and the Hono `POST /interactions` handler exported from `src/index.ts`.
- Use Greenhouse JSON for careers data and never make unmocked AI calls in tests.
- Pass only JSON-serializable values across Workflow step boundaries.
- Keep career state in `CAREERS_STATE` and event state in `EVENT_STATE`.
- Verify Discord signatures against the raw request body before parsing and return JSON from every interactions response.
- Require event results to include a concrete date, source URL, location, and a date within the 14-day window.
- Run `pnpm --filter @workers/secretary typecheck` and `test` after changes.
