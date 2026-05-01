# CLAUDE.md

Type-safe scheduling utility for Cloudflare Workers. Provides `ScheduleController` (cron → handler router) and `createTask` (identity helper for type inference). ESM only, zero runtime dependencies.

## Critical rules

- **Cron matching is exact string comparison** — no parsing or normalisation. Expressions registered with `.task(...)` must match `controller.cron` byte-for-byte.
- **Unmatched crons no-op with `console.warn`** — they do not throw.
- **Multiple handlers per schedule run in parallel** via `Promise.all`.
- **`createTask` is an identity function** — purely for TypeScript inference; do not add runtime behaviour to it.
- **Env defaults to `Cloudflare.Env`** — the ambient namespace from `cf-typegen`. Pass an explicit generic when the consumer needs a custom env shape.
- **ESM only** — `tsdown` is configured for ESM output; `cloudflare:workers` is in `deps.neverBundle`.
- **Path alias**: `~/*` → `src/*`.

## Commands

| Command                 | Description                                      |
| ----------------------- | ------------------------------------------------ |
| `bun run build`         | Build with tsdown (ESM, emits `.d.ts`)           |
| `bun run dev`           | tsdown in watch mode                             |
| `bun run test`          | Run Vitest tests (Workers runtime via Miniflare) |
| `bun run test:coverage` | Run tests with v8 coverage                       |
| `bun run typecheck`     | Type check with `tsgo --noEmit`                  |

Run a single test file: `bun run test -- __tests__/<file>.test.ts`.

## Layout

- `src/schedule-controller.ts` — `ScheduleController` class, `createTask`, types.
- `src/index.ts` — public re-exports.
- `__tests__/test-worker.ts` — entry hosted in Miniflare by `@cloudflare/vitest-pool-workers`.

## Plans

- [api](./plans/api.md) — exports, consumers, usage, build output.
- [roadmap](./plans/roadmap.md) — now / next / later / open questions.
- [decisions](./plans/decisions.md) — architectural decision log.
