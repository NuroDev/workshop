# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Valor is an unofficial REST API for VLR.gg (Valorant esports website) that scrapes and serves structured data about matches, events, news, rankings, and player statistics. Built on Cloudflare Workers with D1 database for edge performance.

**Key characteristics:**
- Web scraping based (prone to breaking when VLR.gg structure changes)
- Type-safe with Zod schema validation
- Scheduled cron jobs for data updates
- OpenAPI documentation via Scalar

## Commands

### Development
```bash
# Start dev server with scheduled trigger support
bun run dev

# Basic dev server without scheduled triggers
bun run start

# Run tests
bun test

# Run tests for a single file
bun test path/to/file.test.ts
```

### Code Quality
```bash
# Run all Biome checks (lint + format)
bun run check

# Format code
bun run format

# Lint and fix
bun run lint
```

### Database
```bash
# Generate Drizzle migrations from schema changes
bun run db:generate

# Apply migrations locally (requires wrangler dev or local D1)
bun run db:migrate:local

# Apply migrations to production
bun run db:migrate:prod

# Open Drizzle Studio for database inspection
bun run db:studio
```

### Deployment
```bash
# Generate Cloudflare Worker types
bun run cf-typegen

# Deploy to Cloudflare
bun run deploy
```

## Architecture

### Core Components

**Entry Point (`src/index.ts`)**
- Hono OpenAPIHono app with Zod validation
- Defines API routes (currently `/health` and `/events`)
- Exports both HTTP handler (`fetch`) and scheduled handler (`scheduled`)
- Scalar documentation at root `/`

**Scraper (`src/scraper.ts`)**
- Web scraping logic for VLR.gg
- `getEvents()` - Main function that scrapes events across multiple pages
- `getEventDates()` - Fetches detailed date info for individual events
- Uses custom DOM utilities for HTML parsing (not cheerio/jsdom)
- Sequential page fetching with 1.5s delay to avoid rate limiting
- Handles multiple date formats via `EventDateRangeSchema`

**Cron Jobs (`src/cron.ts`)**
- Uses custom `CronController` class (not standard Cloudflare syntax)
- Configured to run every 30 minutes (`*/30 * * * *`)
- Fetches events via scraper and upserts into D1 database
- Uses `onConflictDoUpdate` for idempotent updates

**Database (`src/db/`)**
- `schema.ts` - Drizzle ORM schema (currently just `events` table)
- `index.ts` - Database instance factory (`getDb()`)
- `zod.ts` - Zod schemas generated from Drizzle schema with OpenAPI metadata
- Uses Cloudflare D1 (SQLite) as storage
- Migration files stored in `src/db/migrations/`

### Utilities

**DOM Utilities (`src/utils/dom.ts`)**
- Custom DOM manipulation using `htmlparser2` and `domutils`
- jQuery-style API: `querySelector`, `querySelectorAll`, `getText`, `getAttribute`
- Supports class selectors (`.foo`), tag selectors (`div`), and descendant selectors (`.parent .child`)
- Helper functions: `hasClass`, `getChildren`, `removeChildren`, `filter`, `map`, `eq`, `first`

**Cron Controller (`src/utils/cron-controller.ts`)**
- Custom wrapper for Cloudflare scheduled events
- Fluent API: `controller.cron(schedule, handler).cron(schedule, handler)`
- Matches scheduled jobs by cron string and executes handlers

**Zod Schemas (`src/utils/zod.ts`)**
- `EventDateRangeSchema` - Parses date ranges in 3 formats:
  - Full range: "Sep 12, 2025 - Oct 5, 2025"
  - Same month: "Jun 23 - 27, 2022"
  - Single date: "Jun 30, 2022"

### Configuration

**Import Paths**
- Uses `~/*` alias for `./src/*` (configured in `tsconfig.json`)
- Example: `import { getDb } from '~/db'`

**Environment Variables**
- `ENVIRONMENT` - Set to `development` or `production` (defined in `wrangler.jsonc`)
- Drizzle Kit requires: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_DATABASE_ID`, `CLOUDFLARE_D1_TOKEN`

**Database Binding**
- D1 database bound as `DB` in worker environment
- Access via `c.env.DB` in route handlers
- Local database stored in `.wrangler/state/v3/d1/`

### Testing

- Uses Bun's built-in test runner
- MSW (Mock Service Worker) for HTTP mocking
- Test fixtures in `tests/fixtures/` (HTML snapshots from VLR.gg)
- Pattern: Mock both events list page and individual event detail pages

## Development Patterns

### Adding New Endpoints

1. Define Zod schemas in `src/db/zod.ts` with OpenAPI metadata
2. Add route using `createRoute` from `@hono/zod-openapi`
3. Chain with `.openapi()` method on the app
4. Update Scalar docs automatically via `/spec.json`

### Updating Database Schema

1. Modify `src/db/schema.ts` (Drizzle schema)
2. Run `bun run db:generate` to create migration
3. Run `bun run db:migrate:local` to test locally
4. Deploy migration with `bun run db:migrate:prod`
5. Update Zod schemas in `src/db/zod.ts` if needed

### Adding Scrapers

1. Create scraping function in `src/scraper.ts`
2. Use DOM utilities from `src/utils/dom.ts` for parsing
3. Add validation with Zod schemas
4. Handle errors gracefully (currently just returns null/empty arrays)
5. Consider rate limiting (use delays between requests)
6. Add corresponding cron job in `src/cron.ts` if needed

### Working with Cron Jobs

1. Define handler in `src/cron.ts` using `controller.cron(schedule, handler)`
2. Add schedule to `wrangler.jsonc` under `triggers.crons`
3. Test locally with `bun run dev` (includes `--test-scheduled` flag)
4. Access bindings via `c.env` in handler context

## Code Style

- Formatter: Biome (tab indentation, 90 char line width, single quotes)
- Strict TypeScript enabled
- Prefer array generic syntax: `Array<T>` over `T[]`
- No default export restrictions
- JSDoc comments on functions (especially in utilities)
