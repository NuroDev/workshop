# Testing

## Runner

- **Vitest** in a plain Node environment — _not_ `@cloudflare/vitest-pool-workers`.
- Config: `vitest.config.ts` (project name `site`, `~` alias → `./src`).

## Why no Workers pool

Astro's Cloudflare adapter injects build-time virtual imports (e.g. `virtual:astro-cloudflare:config`) into `src/worker.ts`. The Workers pool loads the worker's main script at test start and cannot resolve those without the Astro build step, so we sidestep the pool entirely.

Consequence: Durable Objects (`Dora`, `Universe`) and the worker entrypoint are **not** covered by tests. Coverage scope is intentionally limited to runtime-agnostic utilities.

## Coverage

- Provider: `v8` (`@vitest/coverage-v8`).
- Include glob: `src/utils/**/*.ts`.

## Layout

- Tests live in `__tests__/` mirroring `src/` (e.g. `__tests__/utils/birthday.test.ts`).
- Filename: `*.test.ts`.
- `__tests__/utils/birthday.test.ts` covers `isBirthday()` from `src/utils/birthday.ts` and the `BIRTHDAY` constant from `src/constants.ts`. `vitest.config.ts` retains `passWithNoTests` but it is no longer load-bearing.

## Fixtures / mocking

- No MSW or fixtures in use today — the covered utilities are pure.

## Commands

- `pnpm test` — single run.
- `pnpm test:watch` — watch mode.
