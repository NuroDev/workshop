# AT Protocol PDS Worker

- Keep the Worker as a thin re-export of `@getcirrus/pds`; upstream owns routing, storage, and identity logic.
- Never change `DATA_LOCATION` after the PDS is live because it pins Durable Object placement.
- Keep secrets out of source and use `.dev.vars` locally or `cf workers secrets update` in production.
- Preserve the Vite alias for `pino`.
- Run operator workflows through `pnpm --filter @workers/pds pds -- <command>` and follow the runbooks in `guides/`.
- Run `pnpm --filter @workers/pds build` after changes and `pnpm --filter @workers/pds cf-typegen` after binding changes.

## Cloudflare build watch paths

- Include (repository-relative): `workers/pds/*`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `vite.config.ts`, `tsconfig.json`.
- Exclude: none. Keep these dashboard settings in sync when workspace dependencies change.
