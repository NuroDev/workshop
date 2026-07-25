# Decisions

## 2026-07-25 — Worker-per-component as separate packages

**Context**: Miniflare implements core components (loopback, KV, cache, ...) as internal workers running inside workerd. nanoflare wants the same architecture but modular.

**Decision**: Each internal worker gets its own `@nanoflare/worker-*` package exporting its module source plus its binding contract. `worker-entry` (request logging proxy) is the first.

**Consequences**: Components are independently testable and versioned; the dev server composes them into the workerd config. The pattern is established for future resource workers.

## 2026-07-25 — Worker source as a string constant, no build step

**Context**: The worker is ~10 lines with zero imports; the runtime inlines module source into the workerd config as text anyway.

**Decision**: Keep the source as a plain string in `src/index.ts` instead of compiling a real TS worker at build time.

**Consequences**: No typechecking of the worker body (mitigated by the CLI's end-to-end test running it in real workerd). Revisit when a worker needs imports or grows past trivial size.
