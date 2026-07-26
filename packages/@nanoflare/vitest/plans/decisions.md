# Decisions

## 2026-07-26 — Build on `@vitest/runner`, not `vitest/worker`

**Context**: `@cloudflare/vitest-pool-workers` gets test code into workerd with a module fallback service (27 KB of source), on-demand Vite transformation, and an `UnsafeEval` binding — roughly 135 KB of hand-written TypeScript in total. nanoflare already owns a Rolldown bundler, so pre-bundling might remove all of that. Three spikes were run before committing to an architecture.

**Findings**:

1. `@vitest/runner` uses **zero** `node:` builtins, bundles to ~237 KB, and executes inside workerd. Real tests collected via `describe`/`test` returned correct states (`pass`, `fail`, `pass`).
2. `vitest/worker` — which owns the pool↔worker protocol — bundles (~1.17 MB) but **cannot initialise** in workerd: `Disallowed operation called within global scope`. Stubbing `@sinonjs/fake-timers`, the first offender, moved the failure rather than fixing it, so this is several dependencies deep, not one.
3. Bundling for the `neutral` platform silently externalises any dependency without an `exports` map (it ignores `main`), which only surfaces as a missing module at runtime inside workerd.

**Decision**: Build the harness on `@vitest/runner` and pre-bundle harness + test file into one self-contained worker module. Do not attempt to run `vitest/worker` in workerd. Fix (3) in `@nanoflare/bundle` by defaulting `resolve.mainFields` to `['module', 'main']`, and add an `alias` option so unusable dependencies can be swapped for stubs.

**Consequences**: No module fallback service, no `UnsafeEval`, no Vite dev-server round trip — the entire module-resolution layer of Cloudflare's implementation is unnecessary. The cost is that the pool↔worker protocol (task updates, console forwarding, snapshots) must be implemented on top of `@vitest/runner` rather than inherited. Vitest features that live above the runner (fake timers, snapshots, `expect` extensions) are not automatically available and will need explicit support.

## 2026-07-26 — Harness imports the test file by path

**Context**: The first harness inlined the bundled test source into the generated module. It ran, but collected nothing.

**Decision**: Generate a harness that `import()`s the test file by absolute path, then bundle harness and test together in a single pass.

**Consequences**: Exactly one `@vitest/runner` instance, so `describe`/`test` register into the same collector the harness drives. Inlining is a silent-empty-results failure mode, so the unit test asserts the import form explicitly.
