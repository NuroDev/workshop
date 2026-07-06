# Decisions

## 2026-07-06 — Enable Workers Cache tier

**Context**: Issue #22 requested enabling [Cloudflare Workers Cache](https://blog.cloudflare.com/workers-cache/) in front of the `site` worker. The site is `output: 'static'`, but three routes are `prerender = false` and thus produced by Worker code: `/` (the homepage), `/presence` (→ `Dora`), and `/universe` (→ `Universe`). The Workers Cache tier only affects Worker-produced responses; prerendered pages, static assets, and OG images are served by the `ASSETS` binding and bypass the Worker, so the tier has no bearing on them (they remain cached per `public/_headers`).

**Decision**: Add `"cache": { "enabled": true }` to `wrangler.jsonc` (confirmed against the wrangler 4.107 config schema `CacheOptions`, where `enabled` is the required key). Guard the dynamic routes: `/presence` and `/universe` emit `101` WebSocket upgrades that the platform never caches, so they need no opt-out. For the homepage (`200` HTML embedding a live Discord presence snapshot), drive caching through Astro's route caching rather than hand-set response headers: register the Cloudflare provider (`cacheCloudflare()` from `@astrojs/cloudflare/cache`) under `cache.provider` in `astro.config.ts` and map `/` to `{ maxAge: 60, swr: 300 }` via `routeRules`. The provider emits `Cloudflare-CDN-Cache-Control` and `Cache-Tag` headers that the Workers Cache tier honours, so hits are served from the edge without re-invoking the Worker. `worker-configuration.d.ts` was not regenerated — enabling the cache tier adds no binding to the `Env` surface, so a regen would only introduce unrelated workerd runtime-type churn.

**Why route caching over `Cache-Control: no-store`**: The homepage's only per-request data is the Discord presence snapshot, which is handed to `client:load` widgets that immediately reconnect to the `Dora` DO over WebSocket — so a briefly stale SSR snapshot self-corrects on hydration. That makes the page a good caching candidate rather than one that must be held always-fresh. Route caching keeps the policy declarative in `astro.config.ts` (alongside any future cacheable routes) instead of scattered across page frontmatter, and its provider abstraction maps cleanly onto the Workers Cache tier's `Cloudflare-CDN-Cache-Control`/`Cache-Tag` model. Astro 7.0.5 and `@astrojs/cloudflare` 14.1.0 (both already pinned) support it — route caching is stable as of Astro 7.0 (top-level `cache`/`routeRules`, not the older `experimental` shape) and the `cacheCloudflare` provider ships in `@astrojs/cloudflare@14.0.0`+ — so no dependency bump was needed.

**Consequences**: The homepage is now served from the edge cache on hits, a real latency win for the most-trafficked Worker route, while presence stays live via client-side WebSocket. The remaining Worker routes are two non-cacheable WebSocket upgrades. Prerendered pages, static assets, and OG images still bypass the Worker via the `ASSETS` binding. `ctx.cache.purge()` (tag- or path-based) is available for invalidation — the provider auto-tags each response with its path — but no deploy hook wires it up yet; the `swr` window bounds staleness in the meantime.

## 2026-07-05 — Birthday confetti: client-side gating and corner-launch physics

**Context**: The site uses `output: 'static'` with most pages prerendered at build time. A server-side or build-time date check would bake "not birthday" into static HTML and skew to the server's clock rather than the visitor's local time. A follow-up requirement then changed the motion from a top-down rain to a party-popper burst, under the same pure-CSS, zero-dependency constraint.

**Decision**: Gate the effect entirely in the browser via a `client:only="preact"` island (`src/components/Confetti.tsx`). The pure util `isBirthday()` (`src/utils/birthday.ts`) compares `new Date()` against the `BIRTHDAY` placeholder constant in `src/constants.ts`. `BirthdayDate` is a plain `interface` rather than a Zod schema: there is no runtime boundary, no user input, and no I/O; a schema would add zero safety and risk pulling zod into the client bundle. For the physics, one `@keyframes confetti` with four keyframes (0%/45%/85%/100%) and per-segment timing functions (ease-out-quart rise, ease-in-quad fall) approximates a parabola. Per-piece apex (`--confetti-x`, `--confetti-y`), continued-fall drift (`--confetti-drift`), and tumble (`--confetti-spin`) are inline CSS custom properties; pieces are anchored `bottom-0 left-0/right-0` by origin. Rejected alternatives: nested wrapper elements (doubles DOM), comma-separated `translate`/`rotate` animations (adds complexity), and `canvas-confetti` (adds a dependency).

**Consequences**: Static HTML is byte-identical year-round (no confetti markup in `dist/`). The effect follows the visitor's local timezone and remounts on `ClientRouter` navigations, consistent with the `Meteors` precedent. Because x and y share the same transform, horizontal motion adopts each segment's easing, which reads as air drag and is acceptable for confetti. Tumble is scaled by the apex keyframe fraction (0.45) to distribute spin across the full flight. All physics tunables are named module constants.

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
