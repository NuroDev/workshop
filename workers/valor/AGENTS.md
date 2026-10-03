# Valor Worker

- Keep this Worker workflow-only. `src/index.ts` exports both Workflow classes and an empty default object, with no HTTP or scheduled handler.
- Configure discovery through the `MATCH_DISCOVERY` Workflow schedule and pass only JSON-serializable values across steps.
- Keep Workflow step IDs unique per polling iteration.
- Treat VLR's `data-utc-ts` as US Eastern time and propagate parser/client `Result` errors into Workflow retries.
- Use relative imports in tests because the `@/*` alias points at the wrong directory; the `~/*` source alias works.
- Keep `DISCORD_WEBHOOK_URL` in Cloudflare secrets.
- Run `pnpm --filter @workers/valor typecheck` and `test` after changes.

## Cloudflare build watch paths

- Include (repository-relative): `workers/valor/*`, `packages/@result/fetch/*`, `packages/@vlr-gg/parser/*`, `packages/@vlr-gg/vlr-client/*`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `vite.config.ts`, `tsconfig.json`.
- Exclude: none. Keep these dashboard settings in sync when workspace dependencies change.
