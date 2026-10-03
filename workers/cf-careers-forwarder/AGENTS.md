# CF Careers Forwarder Worker

- Keep the careers Workflow class exported from `src/index.ts` and the Hono `POST /interactions` handler available.
- Use Greenhouse JSON for careers data.
- Pass only JSON-serializable values across Workflow step boundaries.
- Keep career state in `CAREERS_STATE`.
- Verify Discord signatures against the raw request body before parsing and return JSON from every interactions response.
- Run `pnpm --filter @workers/cf-careers-forwarder typecheck` and `test` after changes.

## Cloudflare build watch paths

- Include (repository-relative): `workers/cf-careers-forwarder/*`, `packages/@result/fetch/*`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `vite.config.ts`, `tsconfig.json`.
- Exclude: none. Keep these dashboard settings in sync when workspace dependencies change.
