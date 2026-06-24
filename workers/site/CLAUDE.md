# CLAUDE.md

Guidance for Claude Code working in `workers/site`.

## Summary

Personal portfolio/blog for `nuro.dev` — Astro 7 + Preact + TailwindCSS v4, deployed as a Cloudflare Worker via the Astro Cloudflare adapter. Mostly static (`output: 'static'`) with a few server-rendered endpoints and two Durable Objects (`Dora` for Discord presence, `Universe` for the meteor WebSocket).

## Critical rules

- **Tests run in Node, not the Workers pool.** Astro's adapter injects build-time virtual imports into `src/worker.ts` that `@cloudflare/vitest-pool-workers` cannot resolve. Do not switch pools without solving that first. Coverage is scoped to `src/utils/**/*.ts`; Durable Objects and worker code are deliberately untested.
- **Worker entrypoint is `src/worker.ts`** — it must keep re-exporting `Dora` and `Universe` for the DO bindings declared in `wrangler.jsonc`.
- **Server-rendered Astro endpoints must `export const prerender = false`**; everything else prerenders at build time.
- **Path alias**: `~/` → `./src/`.
- **Required secret**: `DORA_DISCORD_BOT_TOKEN`.
- **Custom Vite plugin**: import any file with `?base64` to get a data URI (defined in `astro.config.ts`).
- Formatting (`oxfmt`) and linting (`oxlint`) run from the monorepo root.

## Commands

| Command           | Description                                                 |
| ----------------- | ----------------------------------------------------------- |
| `pnpm build`      | Build production site to `./dist/`                          |
| `pnpm cf-typegen` | Regenerate `worker-configuration.d.ts` from wrangler config |
| `pnpm check`      | Type-check via `astro check`                                |
| `pnpm deploy`     | Deploy to Cloudflare Workers via wrangler                   |
| `pnpm dev`        | Start Astro dev server (localhost:4321)                     |
| `pnpm preview`    | Preview the built site locally                              |
| `pnpm test`       | Run vitest once                                             |
| `pnpm test:watch` | Run vitest in watch mode                                    |

### Background dev server (for agents)

Astro 7 ships a managed background dev server, built for AI agents that can't hold a long-running foreground process. Astro auto-detects when it's running inside an agent and enables this automatically, so usually **no flag is needed** — `pnpm dev` already backgrounds itself in agent workflows. To force it explicitly, append `--background`:

| Command                 | Description                                          |
| ----------------------- | ---------------------------------------------------- |
| `pnpm dev --background` | Start the dev server as a managed background process |
| `pnpm astro dev status` | Print server status, pid, and uptime                 |
| `pnpm astro dev logs`   | Read the background server's log output              |
| `pnpm astro dev stop`   | Stop the background server                           |

Starting blocks until the server is ready, then prints its URL and pid. Operations are idempotent: a lockfile prevents duplicate instances (a second start returns the existing pid), and `stop` when nothing is running succeeds silently. Each running server also exposes a `/_astro/status` health endpoint.

## Plans

- [Architecture](./plans/architecture.md) — rendering model, entrypoints, bindings, DOs, content collections, frontend stack.
- [Roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions.
- [Testing](./plans/testing.md) — Vitest in Node, why the Workers pool is avoided, coverage scope.
- [Decisions](./plans/decisions.md) — log of architectural choices.
