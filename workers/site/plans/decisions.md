# Decisions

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
