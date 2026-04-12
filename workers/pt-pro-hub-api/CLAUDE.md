# CLAUDE.md

This file provides guidance to Claude Code when working with code in this worker.

## Overview

**PT Pro Hub API** is a multi-tenant Hono + OpenAPI REST API for personal trainer SaaS. Each PT tenant gets isolated D1 + R2 storage. The API serves both the web frontend and future mobile apps.

- **Domain**: `api.ptprohub.com`
- **Framework**: Hono with `@hono/zod-openapi` for typed, documented endpoints
- **Database**: Cloudflare D1 (SQLite) via Drizzle ORM — control plane D1 + per-tenant D1
- **Storage**: Cloudflare R2 for file uploads (exercise videos, progress photos, logos)
- **Payments**: Stripe (platform billing + Stripe Connect for PT-to-client payments)
- **Auth**: Better Auth (configured per-tenant in the app worker, not here)

## Commands

| Command                       | Description                                  |
| ----------------------------- | -------------------------------------------- |
| `bun run cf-typegen`          | Regenerate `worker-configuration.d.ts`       |
| `bun run db:generate`         | Generate control-plane Drizzle migration     |
| `bun run db:generate:tenant`  | Generate tenant Drizzle migration            |
| `bun run db:migrate:local`    | Apply control-plane migrations to local D1   |
| `bun run db:migrate:prod`     | Apply control-plane migrations to remote D1  |
| `bun run deploy`              | Deploy to Cloudflare Workers                 |
| `bun run dev`                 | Local dev server with `wrangler dev`         |
| `bun run test`                | Run vitest once                              |
| `bun run test:watch`          | Run vitest in watch mode                     |
| `bun run typecheck`           | TypeScript type checking                     |

Run `bun run check`, `bun run format`, and `bun run lint` from the **monorepo root**.

## Architecture

### Request Flow

```
Request → CORS → Control Plane Middleware → Route Matching
  ├── /health → Health check (no auth)
  ├── /admin/* → Admin Auth (API key) → Admin routes
  └── /v1/* → Tenant Middleware (resolve slug → D1) → Tenant routes
```

### Multi-tenancy

- **Control Plane D1**: `tenants`, `custom_domains` tables. Stores tenant registry, billing state.
- **Tenant D1**: Per-tenant database with all domain tables (32 tables). Resolved at request time from subdomain or `X-Tenant-Slug` header.
- **Tenant R2**: Per-tenant R2 bucket for file storage. Named `pt-pro-hub-{slug}`.

### Route Modules (15 total)

- `health` — health check
- `admin` — tenant CRUD (provisioning)
- `billing` — platform billing (Stripe Checkout) + Stripe Connect
- `clients` — client CRUD with cursor pagination
- `exercises` — exercise library CRUD with search/filter
- `workouts` — workout builder with nested sections/exercises
- `sessions` — session booking with status machine
- `nutrition` — macro targets, daily logs, meal plans, supplements
- `progress` — body measurements, progress photos, exercise logs, PRs
- `habits` — habit CRUD, daily check-ins, streaks, compliance
- `payments` — payment plans, invoices
- `messages` — conversations, messages
- `notifications` — in-app notifications with unread tracking
- `settings` — tenant branding, timezone, currency
- `uploads` — file uploads to R2 (videos, photos, logos)

### Response Envelope

All responses use `{ data, error }` (or `{ data, cursor, error }` for lists). Data is null on error, error is null on success.

### ID Prefixes

Generated with `nanoid` and prefixed: `ten_`, `cli_`, `exe_`, `wkt_`, `bks_`, `pp_`, `inv_`, `pho_`, `hab_`, `cnv_`, `msg_`, etc.

## Testing

Tests use **Vitest** with `@cloudflare/vitest-pool-workers` (Miniflare). D1 tables are created in `__tests__/setup.ts` via raw SQL. R2 bucket available via Miniflare.

- 64 tests across 13 test files
- Route tests use `app.request(path, init, env)` pattern (passing env as third arg)
- Test tenant created via `POST /admin/tenants` in `beforeEach`

## Cloudflare Bindings

- `CONTROL_PLANE_DB` — D1 database for tenant registry
- `R2_BUCKET` — R2 bucket for file uploads
- `RATE_LIMITER` — Rate limiting binding
- `ADMIN_API_KEY` — Bearer token for admin routes
- `BETTER_AUTH_SECRET` — Auth secret
- `CF_ACCOUNT_ID`, `CF_API_TOKEN` — For D1/R2 provisioning
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` — Stripe integration

## Path Alias

`~/*` maps to `./src/*`. In test files, `@/*` maps to `__tests__/*`.

## Monorepo Dependencies

- `@pt-pro-hub/database` — Shared Drizzle schemas (control-plane + tenant)
- `@pt-pro-hub/validators` — Shared Zod schemas for API I/O
