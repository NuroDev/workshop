# Nuro.dev site Worker

- Keep this Astro site mostly static and use Preact only for interactive islands.
- Run tests in Node rather than the Cloudflare Workers pool.
- Keep `src/worker.ts` as the Worker entrypoint and re-export `Dora` and `Universe` for their Durable Object bindings.
- Set `export const prerender = false` on server-rendered Astro endpoints.
- Keep `DORA_DISCORD_BOT_TOKEN` secret and preserve the `?base64` Vite import plugin.
- Run `pnpm --filter @workers/site check`, `build`, and `test` after changes.
