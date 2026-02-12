# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Valor is an unofficial VLR.gg REST API running on Cloudflare Workers. It scrapes professional Valorant esports data from VLR.gg and serves it through a typed OpenAPI interface.

## Monorepo Structure

- **`packages/@valor/database`** — Drizzle ORM schema, Zod validators (via drizzle-zod), and query helpers for D1
- **`packages/@valor/scraper`** — HTML parser for VLR.gg pages using htmlparser2, with a `VlrClient` fetch wrapper returning `neverthrow` Result types
- **`workers/api`** — Hono + `@hono/zod-openapi` API worker with routes, middleware, cron-triggered scrape workflows, and Scalar API docs UI

## Commands

```bash
# Install dependencies
bun install

# Lint & format (root)
bun run check          # biome check --write
bun run lint           # biome lint
bun run format         # biome format --write

# API worker (from workers/api/)
bun run --cwd workers/api dev          # wrangler dev
bun run --cwd workers/api deploy       # wrangler deploy
bun run --cwd workers/api test         # vitest run
bun run --cwd workers/api test:watch   # vitest (watch mode)
bun run --cwd workers/api cf-typegen   # wrangler types

# Scraper tests (from packages/@valor/scraper/)
bun run --cwd packages/@valor/scraper test
bun run --cwd packages/@valor/scraper test:watch

# Database migrations (from packages/@valor/database/)
bun run --cwd packages/@valor/database generate   # drizzle-kit generate
bun run --cwd packages/@valor/database migrate     # drizzle-kit migrate

# Run a single test file
bun vitest run path/to/file.test.ts --config packages/@valor/scraper/vitest.config.ts
# or for API tests:
bun vitest run path/to/file.test.ts --config workers/api/vitest.config.ts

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

7 tables: `events`, `teams`, `players`, `matches`, `match_maps`, `player_match_map_stats`, `articles`. All use VLR.gg IDs as primary keys except `match_maps` and `player_match_map_stats` (autoincrement). Schema in `packages/@valor/database/src/schema.ts`.

### Error Handling

- Scraper functions return `neverthrow` `Result` types — always check `.isOk()` / `.isErr()`
- API routes return typed error responses via `error()` helper from `utils/response.ts`
- `@hono/zod-openapi` strict typing may require `as any` on 404 response branches

## Testing

- **Scraper**: Vitest with HTML fixture strings in `__tests__/fixtures/html/`
- **API**: Vitest with `@cloudflare/vitest-pool-workers` for D1 integration testing
- Each package has its own `vitest.config.ts`

## Path Aliases

Each sub-package defines `~/*` → `./src/*` in its own `tsconfig.json`. These aliases only resolve within that package — cross-package imports use workspace references (`@valor/database`, `@valor/scraper`).
