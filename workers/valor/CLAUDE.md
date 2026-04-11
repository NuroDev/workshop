# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

**Valor** is a Cloudflare Worker API for tracking Valorant esports matches from VLR.gg. It serves match data via REST endpoints, tracks live matches through Cloudflare Workflows, and sends Discord webhook notifications for match events.

- **Domain**: `valor.nuro.gg`
- **Framework**: Hono with `@hono/zod-openapi` for typed, documented endpoints
- **Database**: Cloudflare D1 (SQLite) via Drizzle ORM
- **Async Processing**: Cloudflare Workflows for match tracking state machine
- **Scheduled Jobs**: Hourly cron (`0 * * * *`) discovers new matches to track

## Commands

| Command                    | Description                             |
| -------------------------- | --------------------------------------- |
| `bun run cf-typegen`       | Regenerate `worker-configuration.d.ts`  |
| `bun run db:generate`      | Generate new Drizzle migration          |
| `bun run db:migrate:local` | Apply migrations to local D1            |
| `bun run db:migrate:prod`  | Apply migrations to production D1       |
| `bun run deploy`           | Deploy to Cloudflare                    |
| `bun run dev`              | Local dev server with `wrangler dev`    |
| `bun run test:watch`       | Run vitest in watch mode                |
| `bun run test`             | Run vitest once                         |
| `bun run typecheck`        | TypeScript type checking                |
| `bun vitest <pattern>`     | Run a single test file matching pattern |

Run `bun run check`, `bun run format`, and `bun run lint` from the **monorepo root**, not this directory.

## Architecture

### Request Flow

```
Request → Rate Limiter → Cache Middleware → Auth (if needed) → Zod Validation → Handler → Response
```

All responses use a standardized envelope: `{ data, error }` (or `{ data, cursor, error }` for lists). Data is null on error, error is null on success.

### Key Layers

- **Routes** (`src/routes/`) — OpenAPI-typed Hono route handlers. Three endpoints: `GET /matches`, `GET /matches/{id}`, `POST /matches/track`.
- **Middleware** (`src/middleware/`) — Bearer auth, smart caching (TTL varies by match status), rate limiting via Cloudflare binding.
- **Database** (`src/db/`) — Drizzle ORM instance, Zod schemas generated from Drizzle tables, D1 migrations. Schema is imported from `@valor/database`.
- **Utilities** (`src/utils/`) — Match scheduling, Discord embeds, idempotent upserts, scheduled job controller.
- **Workflow** (`src/index.ts`) — `MatchTrackerWorkflow` extends `MatchTrackerEntrypoint` from `@valor/workflows`. Hooks: `onMatchStart`, `onMatchComplete` send Discord notifications.

### Monorepo Dependencies

This worker depends on four internal packages:

- `@valor/database` — Shared Drizzle schema definitions
- `@valor/parser` — HTML parser for VLR.gg match pages
- `@valor/vlr-client` — HTTP client for VLR.gg
- `@valor/workflows` — Workflow base class (`MatchTrackerEntrypoint`)

### Database

Six tables: `events`, `teams`, `matches`, `match_maps`, `players`, `player_match_map_stats`. Timestamps are stored as Unix milliseconds (integer). All inserts use `onConflictDoUpdate` for idempotent upserts.

### Caching Strategy

- Upcoming matches: 5 min
- Live matches: no-cache
- Completed matches: 1 hr
- 404s: 1 min

### Pagination

Cursor-based: order by ID descending, fetch `limit + 1` to detect next page, return last ID as cursor.

## Testing

Tests use **Vitest** with `@cloudflare/vitest-pool-workers` (Miniflare). D1 migrations are applied automatically in `__tests__/setup.ts` via `beforeAll`. Each test suite clears tables in `beforeEach`.

- Route tests use `testClient` from `hono/testing`
- Workflow tests use `introspectWorkflowInstance` for step inspection

## Environment Setup

Copy `.example.env` to `.env` and fill in values for `API_TOKEN` and `DISCORD_WEBHOOK_URL` before running locally.

## Cloudflare Bindings

Defined in `wrangler.jsonc` and typed in `worker-configuration.d.ts` (auto-generated):

- `API_TOKEN` — Bearer token for protected endpoints
- `DB` — D1 database
- `DISCORD_WEBHOOK_URL` — Discord webhook for notifications
- `MATCH_TRACKER` — Workflow binding
- `RATE_LIMITER` — Cloudflare Rate Limit binding

## Path Alias

`~/*` maps to `./src/*` (configured in `tsconfig.json`). In test files, `@/*` maps to `__tests__/*`.
