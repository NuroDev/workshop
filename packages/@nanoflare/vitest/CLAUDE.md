# CLAUDE.md

`@nanoflare/vitest` — running Vitest tests **inside workerd**. Currently ships the execution core (`runTestFileInWorkerd`); the Vitest plugin that wires this into `vitest run` is next.

## Entry points

- `@nanoflare/vitest` → `src/index.ts` — exports `runTestFileInWorkerd`, `createHarnessSource`, `TestRunError`, and the harness result types.

## Critical rules

- Build on **`@vitest/runner`**, never `vitest/worker`. The latter bundles fine (~1.17 MB) but its module graph performs disallowed operations (timers, random) in global scope, which workerd rejects at startup — verified, and not fixable by stubbing a single dependency. `@vitest/runner` uses zero `node:` builtins and runs cleanly.
- The harness imports the test file **by path, never inlined**. Inlining produces two `@vitest/runner` instances, so the test registers into one collector while the harness runs another and nothing executes. One bundle = one runner instance = shared collector state.
- Everything is **pre-bundled** with `@nanoflare/bundle`. This is the whole reason nanoflare can skip the module fallback service, on-demand Vite transformation, and `UnsafeEval` binding that `@cloudflare/vitest-pool-workers` needs.
- Test worker runs with `nodejs_compat` by default; user tests commonly need Node builtins.
- Fixtures under `__tests__/fixtures/` are themselves `*.test.ts` and must stay excluded from this package's own Vitest run — they are meant to execute inside workerd via the harness, not in Node.

## Commands

| Command          | Description                                              |
| ---------------- | -------------------------------------------------------- |
| `pnpm build`     | Build with tsdown (outputs to `dist/`)                   |
| `pnpm test`      | Run tests once via Vitest (bundles + boots real workerd) |
| `pnpm typecheck` | Type check via `tsc --noEmit`                            |

## Plans

- [api](./plans/api.md) — exports, consumers, usage
- [roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions
- [decisions](./plans/decisions.md) — architectural decisions and rationale
