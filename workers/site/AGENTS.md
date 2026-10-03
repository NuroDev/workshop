# Nuro.dev site Worker

- Keep this Astro site mostly static and use Preact only for interactive islands.
- Run tests in Node rather than the Cloudflare Workers pool.
- Keep `src/worker.ts` as the Worker entrypoint and re-export `Dora` and `Universe` for their Durable Object bindings.
- Set `export const prerender = false` on server-rendered Astro endpoints.
- Keep `DORA_DISCORD_BOT_TOKEN` secret and preserve the `?base64` Vite import plugin.
- Run `pnpm --filter @workers/site typecheck`, `build`, and `test` after changes.

## Cloudflare build watch paths

- Include (repository-relative): `workers/site/*`, `packages/@discord/listener/*`, `packages/@result/fetch/*`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `vite.config.ts`, `tsconfig.json`.
- Exclude: none. Keep these dashboard settings in sync when workspace dependencies change.
