# Testing

## Runner

`vitest` with the default Node pool. Configured in `vitest.config.ts`.

## Why not the Workers pool

Astro's Cloudflare adapter injects build-time virtual imports
(e.g. `virtual:astro-cloudflare:config`) into the worker entrypoint
that `wrangler.jsonc` points at (currently
`@astrojs/cloudflare/entrypoints/server`).
`@cloudflare/vitest-pool-workers` loads that entrypoint at test start
and cannot resolve the virtual modules without the Astro build running
first. Until that build step can be wired into the pool's loader, we
run tests in plain Node and rely on the production `astro build` for
end-to-end validation.

## Coverage scope

`src/utils/**/*.ts`. Pages, layouts, and components are visual and best
validated by running `bun run dev` and comparing against the reference
screenshots; the worker entrypoint is just the Astro adapter handler,
not worth unit-testing.

## What lives in `__tests__`

- `__tests__/utils/cn.test.ts` — sanity checks on the
  `clsx` + `tailwind-merge` helper. Mirrors `workers/site`.

## Running

| Command              | What it does |
| -------------------- | ------------ |
| `bun run test`       | One-shot run |
| `bun run test:watch` | Watch mode   |
