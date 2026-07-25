# Decisions

## 2026-07-25 — Export-surface smoke test instead of behavioural tests

**Context**: The umbrella has no logic, so behavioural tests would duplicate the component packages' suites; but nothing caught a re-export drifting out of sync with a component's API (rename upstream, forget the umbrella).

**Decision**: One smoke test (`__tests__/exports.test.ts`) asserts every public function/class is exported and the config schema round-trips. Component packages are aliased to their sources in `vitest.config.ts`, so it runs unbuilt like the other suites.

**Consequences**: A missing or renamed re-export fails `pnpm test` immediately. The export lists in the test are a deliberate second copy of the surface; keep them in sync with `src/index.ts`.

## 2026-07-25 — Umbrella package over a monolith

**Context**: nanoflare's goal is a heavily modular Miniflare/Wrangler alternative: one package per core component, ESM-only, tsdown-built.

**Decision**: Ship components as `@nanoflare/*` packages (`config`, `runtime`, `worker-entry`, `cli`) and keep `nanoflare` as a zero-logic umbrella that re-exports the public API and owns the user-facing bin.

**Consequences**: Consumers can depend on exactly the layer they need (e.g. just the runtime); the umbrella stays trivially reviewable. Adding a component means a new scoped package plus re-exports here when public.
