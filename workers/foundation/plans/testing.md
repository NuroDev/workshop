# Testing

## Runner

- **Vitest** with `@cloudflare/vitest-pool-workers`. Tests run inside the
  Cloudflare Workers runtime (Miniflare), so D1, R2, and other Workers APIs
  are available natively without mocking.
- Config: [`../vitest.config.ts`](../vitest.config.ts).

## Commands

```bash
bun run test         # one-shot run
bun run test:watch   # watch mode
```

## Miniflare setup

Configured in `vitest.config.ts`:

- **D1**: binding `DB`, migrations auto-applied from `src/db/migrations/` via
  `readD1Migrations` + `d1Migrations`.
- **R2**: bucket `BLOB_ASSETS`.
- **Bindings**: `BETTER_AUTH_SECRET` (test value, 32+ chars) and
  `BETTER_AUTH_URL` (`http://localhost:3000`) injected directly.
- **Compat flags**: a handful of `enable_nodejs_*` flags are turned on to
  satisfy TanStack Start / React Email dependencies.
- **Wrangler**: reads `./wrangler.jsonc` for the rest of the config.

A workaround alias block resolves several `#tanstack-*` virtual entries to
`fake-start-entry.js` in the installed `@tanstack/start-client-core` dist —
Vitest does not currently resolve these on its own (see TODO in
`vitest.config.ts`).

`__tests__/setup.ts` runs as the setup file for every test file.

## Layout

```
__tests__/
├── auth.test.ts
├── data-export.test.ts
├── db.test.ts
├── env.d.ts
├── helpers.ts
├── lib/
│   ├── email.test.ts
│   ├── id-prefixes.test.ts
│   └── storage.test.ts
├── passkey.test.ts
├── r2.test.ts
├── setup.ts
├── theme.test.ts
└── tsconfig.json
```

Tests live in the top-level `__tests__/` dir (mirrors `src/lib/...` under
`__tests__/lib/...`). Filename pattern: `*.test.ts`.

## What's mocked vs real

- **D1, R2, EMAIL bindings**: Miniflare-provided; no mocks. Email sends are
  intercepted by Miniflare's send_email simulator.
- **External HTTP**: none currently — there are no MSW handlers in this
  worker. If outbound HTTP is added, follow the workshop convention and use
  MSW for fixtures.

## Coverage

No coverage threshold or report is wired up in this worker. Workshop standard
is 80% on critical paths via `@vitest/coverage-v8` — adopt when the suite
stabilises.
