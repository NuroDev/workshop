# AT Protocol PDS Worker

- Keep the Worker as a thin re-export of `@getcirrus/pds`; upstream owns routing, storage, and identity logic.
- Never change `DATA_LOCATION` after the PDS is live because it pins Durable Object placement.
- Keep secrets out of source and use `.dev.vars` locally or `wrangler secret put` in production.
- Preserve the Vite alias for `pino`.
- Run operator workflows through `pnpm --filter @workers/pds pds -- <command>` and follow the repository runbooks.
- Run `pnpm --filter @workers/pds build` after changes and `pnpm --filter @workers/pds types` after binding changes.
