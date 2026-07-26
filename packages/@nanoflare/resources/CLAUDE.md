# CLAUDE.md

`@nanoflare/resources` — the declarative API. Exports `cf`, the namespace of
resources you can define; today that is `cf.worker`.

## Entry points

- `@nanoflare/resources` → `src/index.ts` — exports `cf`, `worker`,
  `getWorkerDefinition`, `isNanoflareWorker`, `WORKER_DEFINITION`, and types.

## Critical rules

- This package is **bundled into user workers**, so it must stay
  dependency-free at runtime (`@nanoflare/runtime` is imported for types only)
  and use no Node APIs.
- `worker()` attaches its config under a **non-enumerable** `Symbol.for` key.
  Both properties matter: workerd validates the default export and rejects
  non-handler values, so config must not be an enumerable property; and a
  declared worker is normally bundled, so only the global symbol registry
  gives the reader's copy of this module the same key.
- The config is frozen and snapshotted, so mutating the caller's options
  object afterwards cannot change what a worker reports.
- `__tests__/runs-in-workerd.test.ts` is the guard that matters: it bundles a
  declared worker and serves it in real workerd. Keep it passing — a
  regression here is invisible to unit tests.

## Commands

| Command          | Description                            |
| ---------------- | -------------------------------------- |
| `pnpm build`     | Build with tsdown (outputs to `dist/`) |
| `pnpm test`      | Run tests once via Vitest              |
| `pnpm typecheck` | Type check via `tsc --noEmit`          |

## Plans

- [api](./plans/api.md) — exports, consumers, usage
- [roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions
- [decisions](./plans/decisions.md) — architectural decisions and rationale
