# foundation

TanStack Start app on Cloudflare Workers providing a reference auth +
account-management foundation: email/password & passkey login, two-factor,
profile/avatar/theme settings, and async GDPR data export. Deployed at
`foundation.nuro.dev`.

## Critical rules

- Vite plugin order is load-bearing:
  `cloudflare()` → `tanstackStart()` → `react()` → `tailwindcss()`.
- Base UI imports use lowercase paths (`@base-ui/react/button`, **not**
  `/Button`).
- Server functions use `createServerFn(...).inputValidator(...)` — not
  `.validator()`.
- Access Cloudflare bindings via `import { env } from 'cloudflare:workers'`
  inside request handlers; never at module top-level.
- The `EMAIL` binding is `remote: true` — `wrangler dev` sends **real** email
  once the sending domain is onboarded.
- R2 export-zip lifecycle (`exports/` → expire 7 days) must be configured per
  environment; the app does not sweep these objects.

## Quick commands

```bash
bun run dev                # dev server on :3000
bun run build              # production build
bun run deploy             # build + wrangler deploy
bun run cf-typegen         # regenerate worker-configuration.d.ts
bun run db:generate        # drizzle-kit generate
bun run db:migrate:local   # apply D1 migrations locally
bun run db:migrate:remote  # apply D1 migrations to remote
bun run test               # vitest (Cloudflare Workers pool)
```

## Plans

- [Architecture](./plans/architecture.md) — request flow, bindings, data
  export pipeline, schema layout
- [Roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions
- [Testing](./plans/testing.md) — Miniflare setup, fixtures, coverage state
- [Decisions](./plans/decisions.md) — ADR log

For workshop-wide style/toolchain rules, see
[../../plans/style-guide.md](../../plans/style-guide.md) and
[../../plans/toolchain.md](../../plans/toolchain.md).
