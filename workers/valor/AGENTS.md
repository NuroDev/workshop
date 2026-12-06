# Valor Worker

- Keep this Worker's application logic workflow-only. `src/index.ts` exports both Workflow classes and a default `fetch` handler that returns 404, with no scheduled handler.
- Configure discovery through the `MATCH_DISCOVERY` Workflow schedule and pass only JSON-serializable values across steps.
- Keep Workflow step IDs unique per polling iteration.
- Treat VLR's `data-utc-ts` as US Eastern time and propagate parser/client `Result` errors into Workflow retries.
- Use `#/`-prefixed package imports with file extensions, such as `#/utils/matches.ts`, within the workspace, including tests.
- Keep `DISCORD_BOT_TOKEN` and `DISCORD_CHANNEL_ID` in Cloudflare secrets. The channel must be a forum. Each match posts into its own thread, created by the first post and reused through the thread id in the hook step's cached result. Thread tags are resolved by name from the forum's `available_tags`, so a tag missing from the forum is skipped.
- Run `pnpm --filter @workers/valor typecheck` and `test` after changes.

## Cloudflare build watch paths

- Include (repository-relative): `workers/valor/*`, `packages/@result/fetch/*`, `packages/@vlr-gg/parser/*`, `packages/@vlr-gg/vlr-client/*`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `vite.config.ts`, `tsconfig.json`.
- Exclude: none. Keep these dashboard settings in sync when workspace dependencies change.
