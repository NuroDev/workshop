# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Valor is an unofficial VLR.gg REST API running on Cloudflare Workers. It scrapes professional Valorant esports data from VLR.gg and serves it through a typed OpenAPI interface.

## Monorepo Structure

- **`packages/@valor/scraper`** — HTML parser for VLR.gg pages using htmlparser2, with a `VlrClient` fetch wrapper returning `better-result` Result types
- **`packages/@valor/vlr-client`** — Typed Hono RPC client for the API (uses `hc` from `hono/client`)
- **`workers/api`** — Hono + `@hono/zod-openapi` API worker with routes, middleware, cron-triggered scrape workflows, Scalar API docs UI, and Drizzle ORM schema/queries for D1
- **`scripts/`** — Backfill and utility scripts

Build orchestration uses **Turbo** (`turbo.json` at root). Commands like `bun run build`, `bun run dev`, and `bun run deploy` delegate to Turbo.

## Commands

All commands run from the repo root via workspace scripts.

```bash
# Install dependencies
bun install

# Lint & format
bun run check          # biome check --write
bun run lint           # biome lint
bun run format         # biome format --write

# API worker
bun run dev            # wrangler dev
bun run deploy         # wrangler deploy
bun run cf-typegen     # wrangler types

# Testing (Vitest projects via root config)
bun run test           # run all tests (all packages)
bun run test:api       # API tests only (--project api)
bun run test:scraper   # scraper tests only (--project @valor/scraper)
bun run test:client    # vlr-client tests only (--project @valor/vlr-client)

# Run a single test file (must specify the correct project)
bun vitest run path/to/file.test.ts --project @valor/scraper
bun vitest run path/to/file.test.ts --project api

# Database migrations
bun run db:generate    # drizzle-kit generate
bun run db:migrate     # drizzle-kit migrate

# Backfill script
bun run scripts/backfill.ts
```

## Architecture

### Data Flow

```
VLR.gg HTML → VlrClient.fetch*() → Result<string> → parse*() → Result<Parsed[]>
  → Workflow upserts to D1 via Drizzle → API routes query D1 → OpenAPI JSON response
```

### Scraping Pipeline

- **Cron triggers** (defined in `wrangler.jsonc`) dispatch Cloudflare Workflows
- **6 cron schedules**: every minute (live match tracking), every 30min, 2h, 6h, daily, weekly
- `handleScheduled()` in `src/scheduled/index.ts` routes cron patterns to workflow dispatches
- **4 workflows** in `src/workflows/`: match-list, match-detail, events, news
- Live match tracking (`* * * * *`) detects active matches and spawns per-match detail workflows
- All DB writes use `onConflictDoUpdate()` for idempotent upserts

### API Layer

- Routes: events, health, matches, news, players, teams — mounted at `/api/v1/*`
- OpenAPI spec at `/api/openapi.json`, Scalar docs UI at `/`
- Routes use `@hono/zod-openapi` with `createRoute()` + `.openapi(route, handler)` chaining
- Cursor-based pagination (fetches `limit + 1` to detect next page)
- Response envelope: `{ data, error }` or `{ data, error, cursor }` for paginated
- Rate limiting: 120 req/min per IP (in-memory, 60s window)
- `dbMiddleware` initializes Drizzle and stores it in Hono context as `db`

### Custom DOM Selector Engine (`@valor/scraper`)

The CSS selector engine in `dom.ts` supports `tag.class1.class2#id[attr="val"]` but does **NOT** support descendant selectors (spaces). For parent-child queries, use two steps:

```ts
const parent = querySelector(root, 'div.parent');
const child = querySelector(parent, 'span.child');
```

### Key VLR.gg HTML Patterns

- Match lists: `a.match-item`
- Event lists: `a.event-item`
- News lists: `a.article-item`
- Match detail maps: `div.vm-stats-game` with `data-game-id` attribute
- Player stat tables: `wf-table-inset mod-overview` (2 per map, 1 per team)
- Stat side variants: `mod-both` (total), `mod-t` (T-side), `mod-ct` (CT-side) spans

### Database Schema

7 tables: `events`, `teams`, `players`, `matches`, `match_maps`, `player_match_map_stats`, `articles`. All use VLR.gg IDs as primary keys except `match_maps` and `player_match_map_stats` (autoincrement). Schema in `workers/api/src/db/schema.ts`, queries in `workers/api/src/db/queries/`, Zod validators in `workers/api/src/db/zod.ts`.

### Error Handling

- Scraper functions return `better-result` `Result` types — always check `.isOk()` / `.isErr()`
- API routes return typed error responses via `error()` helper from `utils/response.ts`
- `@hono/zod-openapi` strict typing may require `as any` on 404 response branches

## Testing

- **Scraper**: Vitest with HTML fixture strings in `__tests__/fixtures/html/`
- **API**: Vitest with `@cloudflare/vitest-pool-workers` for D1 integration testing
- Each package has its own `vitest.config.ts`

## Path Aliases

Each sub-package defines `~/*` → `./src/*` in its own `tsconfig.json`. These aliases only resolve within that package — cross-package imports use workspace references (`@valor/scraper`).
