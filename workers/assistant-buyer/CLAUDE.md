# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

**assistant-buyer** is a personal Cloudflare Worker that monitors tracked product URLs for stock/availability transitions and either notifies or attempts end-to-end checkout on a drop. Designed for a single user (admin UI gated by Cloudflare Access).

- **Domain**: `buy.nuro.gg`
- **Framework**: Hono with `@hono/zod-openapi`
- **Database**: Cloudflare D1 (SQLite) via Drizzle ORM
- **Hot polling**: one Durable Object per tracked product (`ProductWatcher`) with alarm-driven polling
- **Slow polling**: `ScheduleController` cron (`* * * * *`) reconciles DOs + polls slow-tier products
- **Notifications**: Discord webhook
- **Sites**: adapter-per-site plugin pattern (`src/adapters/<slug>/`) — initially `imax` and `ticketmaster`

## Commands

| Command                    | Description                            |
| -------------------------- | -------------------------------------- |
| `bun run cf-typegen`       | Regenerate `worker-configuration.d.ts` |
| `bun run db:generate`      | Generate new Drizzle migration         |
| `bun run db:migrate:local` | Apply migrations to local D1           |
| `bun run db:migrate:prod`  | Apply migrations to production D1      |
| `bun run deploy`           | Deploy to Cloudflare                   |
| `bun run dev`              | Local dev server with `wrangler dev`   |
| `bun run test:watch`       | Run vitest in watch mode               |
| `bun run test`             | Run vitest once                        |
| `bun run typecheck`        | TypeScript type checking               |

Run `bun run check`, `bun run format`, and `bun run lint` from the **monorepo root**.

## Architecture

### Request flow

```
Cloudflare Access  →  Hono API (products/profiles/attempts)  →  D1
                                                                  ↑
      ProductWatcher (DO, one per active product)  — alarm loop — ┘
           ↓
      adapter.checkStock → state diff → Discord embed
           ↓
      mode='auto' + inStock → adapter.attemptPurchase → log attempt
```

### Layers

- **Routes** (`src/routes/`) — OpenAPI-typed Hono handlers for product/profile CRUD, attempt history, admin HTML page.
- **Middleware** (`src/middleware/`) — Cloudflare Access JWT verification, rate limiting.
- **Adapters** (`src/adapters/<slug>/`) — per-site stock detection + checkout replay. Each exports a `StoreAdapter` implementation keyed in `src/adapters/registry.ts`.
- **Durable Object** (`src/durable-objects/product-watcher.ts`) — `ProductWatcher` runs an alarm loop per product, writes `attempts` rows, fires Discord embeds.
- **Crypto vault** (`src/utils/crypto.ts`) — AES-GCM envelope encryption for card + site credentials. Master key in `ENCRYPTION_KEY` secret.

### Database

Three tables: `products`, `checkout_profiles`, `attempts`. Timestamps stored as Unix milliseconds. See `src/db/schema.ts`.

### Envelope encryption

- `ENCRYPTION_KEY` = 32 random bytes base64-encoded, held as a Workers Secret.
- Each ciphertext row has a random 12-byte IV stored alongside.
- `card_last4` + `card_brand` are stored in plaintext for display; full card number + CVV are inside the ciphertext.
- Plaintext is only materialised inside an adapter's checkout step.

## Testing

Tests use **Vitest** with `@cloudflare/vitest-pool-workers` (Miniflare). D1 migrations applied automatically in `__tests__/setup.ts`. MSW mocks outbound HTTP in adapter tests.

- Route tests use `testClient` from `hono/testing`
- Adapter tests mock the target site via MSW fixtures

## Environment setup

Copy `.example.env` to `.env` and fill in values for:

- `ENCRYPTION_KEY` — `openssl rand -base64 32`
- `DISCORD_WEBHOOK_URL` — webhook for notifications
- `CF_ACCESS_AUD` + `CF_ACCESS_TEAM_DOMAIN` — Cloudflare Access application details

## Cloudflare bindings

Defined in `wrangler.jsonc` and typed via `worker-configuration.d.ts` (auto-generated):

- `DB` — D1 database
- `PRODUCT_WATCHER` — Durable Object namespace
- `ADMIN_RL` — rate limit binding for admin API
- `ENCRYPTION_KEY` — (secret) AES-GCM master key, base64
- `DISCORD_WEBHOOK_URL` — (secret) Discord webhook
- `CF_ACCESS_AUD` / `CF_ACCESS_TEAM_DOMAIN` — (vars) Access application config
- `DRY_RUN` — (var) when `'1'` the `auto` mode stops short of the final checkout submission

`BROWSER` (Browser Rendering) is added in Phase 5 for the Ticketmaster adapter.

## Path alias

`~/*` maps to `./src/*` (configured in `tsconfig.json`). In test files, `@/*` maps to `__tests__/*`.

## Scope honesty

- **IMAX** — Shopify-backed; realistic full auto-checkout target. The cart + `/checkout` steps are wired up. The final `submitCheckout` step is a well-commented stub — the first live test **must** run with `DRY_RUN=1` so you can capture the live flow and fill in the payment submission without burning a variant.
- **Ticketmaster** — notify-only is realistic. Full auto-checkout is blocked by WAF + Queue-it + multi-vendor bot defenses. The adapter detects Queue-it / captcha walls and returns typed errors so Discord still pings you. `src/utils/browser.ts` is a feature-flag point for an optional Browser Rendering escalation — enable only if you're willing to add `@cloudflare/puppeteer` + accept the cost.

## Deploy checklist

Run from **this worker's directory** unless otherwise noted.

1. `bun install` (from the repo root).
2. From root: `bun run typecheck && bun run test && bun run check` — all three must be green.
3. `wrangler d1 create assistant-buyer-data` → copy the returned `database_id` into `wrangler.jsonc`.
4. `bun run db:migrate:prod` — apply migrations to production D1.
5. Set secrets:
    - `wrangler secret put ENCRYPTION_KEY` — value from `openssl rand -base64 32`, store a backup somewhere safe. **Rotating this key requires re-entering every checkout profile.**
    - `wrangler secret put DISCORD_WEBHOOK_URL`
    - (optional) Override `CF_ACCESS_AUD` / `CF_ACCESS_TEAM_DOMAIN` in `wrangler.jsonc` → re-run `bun run cf-typegen`.
6. Configure a Cloudflare Access application for `buy.nuro.gg` (or your chosen domain), and wire the AUD from that application into the worker's vars. Until Access is configured, the middleware no-ops and anyone with the URL can hit the API.
7. `bun run deploy`. First deploy creates the DO namespace using migration tag `v1` — don't change that tag unless you're doing a class rename.
8. Leave `DRY_RUN=1` (the default) for the first live drop test. Add a known product to `/admin`, flip `mode=auto`, and confirm:
    - An `attempts` row lands with `outcome=checkout_success` and an `orderRef` starting with `dry-run:`.
    - A Discord embed arrives.
9. Once you've captured the live Shopify checkout flow (see the TODO in `src/adapters/imax/checkout.ts`'s `submitCheckout`), implement the remaining steps, set `DRY_RUN=0`, and redeploy.

## Observability

Workers Observability logs + traces are enabled by default (`observability.enabled=true` in `wrangler.jsonc`). Useful queries:

- `outcome = "error"` in the `attempts` table — D1 SQL console in the Cloudflare dashboard.
- Worker logs filtered by DO instance id to follow a single product's alarm loop.
