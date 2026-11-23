# Valor Worker

- Keep this Worker's application logic workflow-only. `src/index.ts` exports both Workflow classes and a default `fetch` handler that returns 404, with no scheduled handler.
- Configure discovery through the `MATCH_DISCOVERY` Workflow schedule and pass only JSON-serializable values across steps.
- Keep Workflow step IDs unique per polling iteration.
- Treat VLR's `data-utc-ts` as US Eastern time and propagate parser/client `Result` errors into Workflow retries.
- Use `#/`-prefixed package imports with file extensions, such as `#/utils/matches.ts`, within the workspace, including tests.
- Keep `DISCORD_WEBHOOK_URL` in Cloudflare secrets. It must be a forum channel webhook: each match posts into its own thread, created by the first post's `thread_name` and reused through `thread_id` from the hook step's cached result.
- Run `pnpm --filter @workers/valor typecheck` and `test` after changes.

## Cloudflare build watch paths

- Include (repository-relative): `workers/valor/*`, `packages/@result/fetch/*`, `packages/@vlr-gg/parser/*`, `packages/@vlr-gg/vlr-client/*`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `vite.config.ts`, `tsconfig.json`.
- Exclude: none. Keep these dashboard settings in sync when workspace dependencies change.
