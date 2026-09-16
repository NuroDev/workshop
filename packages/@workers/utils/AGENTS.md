# Worker utilities package

- Keep cron matching as exact string comparison; unmatched schedules warn and no-op.
- Run handlers registered for the same schedule in parallel.
- Keep `createTask` as a runtime identity function used only for type inference.
- Default the environment type to `Cloudflare.Env` and accept an explicit generic for custom bindings.
- Preserve ESM-only output and keep `cloudflare:workers` external.
- Run `pnpm --filter @workers/utils build`, `typecheck`, and `test` after changes.
