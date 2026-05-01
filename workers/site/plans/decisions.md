# Decisions

## 2026-05-01 — Adopted plans/ structure

**Context**: Per the workshop-wide convention adopted on 2026-05-01.
**Decision**: This worker uses the standard worker plans set (architecture / roadmap / testing / decisions).
**Consequences**: CLAUDE.md is now an index; detail lives here.

## Vitest in Node, not the Workers pool

**Context**: Astro's Cloudflare adapter injects build-time virtual imports (e.g. `virtual:astro-cloudflare:config`) into `src/worker.ts`. `@cloudflare/vitest-pool-workers` loads the worker's main script at test start and can't resolve those virtuals without the Astro build pipeline.
**Decision**: Run tests in a plain Node environment via Vitest and scope coverage to `src/utils/**/*.ts`.
**Consequences**: Durable Objects (`Dora`, `Universe`) and worker code are not exercised by automated tests; only runtime-agnostic utilities are covered.

## `output: 'static'` with selective server endpoints

**Context**: The site is mostly content (blog posts, timeline, social links) but needs a few live endpoints (`/presence` for Dora, `/universe` for the meteor WebSocket).
**Decision**: Default to static output and opt specific endpoints into SSR with `export const prerender = false`.
**Consequences**: Most of the site ships as static assets; the worker only handles the handful of dynamic routes plus Durable Object upgrades.

## SQLite-backed Durable Objects from day one

**Context**: `wrangler.jsonc` migration `v1` declares both DOs via `new_sqlite_classes`.
**Decision**: Use the SQLite storage backend for `Dora` and `Universe`.
**Consequences**: Both DOs gain SQL storage capabilities without a later migration.
