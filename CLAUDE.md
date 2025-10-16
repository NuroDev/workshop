# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Valor is an unofficial REST API for VLR.gg (Valorant esports site) built on Cloudflare Workers. It scrapes VLR.gg HTML to provide structured access to Valorant esports data including events, matches, news, rankings, and player statistics.

**Important**: This API relies on web scraping and is prone to breaking when VLR.gg's HTML structure changes. Parser functions must be carefully maintained and tested.

## Development Commands

```bash
# Development
bun run dev                    # Start local development server with scheduled triggers
bun run start                  # Start local development server without scheduled triggers

# Testing
bun run test                       # Run all tests once
bun run test:watch             # Run tests in watch mode

# Code Quality
bun run check                  # Run Biome check (lint + format)
bun run lint                   # Lint and auto-fix with Biome
bun run format                 # Format code with Biome

# Database
bun run db:generate            # Generate Drizzle migrations from schema
bun run db:migrate:local       # Apply migrations to local D1 database
bun run db:migrate:prod        # Apply migrations to production D1 database
bun run db:studio              # Open Drizzle Studio to inspect database

# Deployment
bun run deploy                 # Deploy to Cloudflare Workers
bun run cf-typegen             # Generate TypeScript types from wrangler.jsonc
```

## Testing

Tests use Vitest with `@cloudflare/vitest-pool-workers` to simulate the Cloudflare Workers environment. The test setup (tests/setup.ts) applies D1 migrations and seed data before running tests.

Run a single test file:
```bash
bun test tests/parsers/events/id.test.ts
```

Run tests matching a pattern:
```bash
bun test -t "should parse event ID"
```

Test scheduled jobs locally:
```bash
curl -sSL "http://localhost:8787/__scheduled?cron=*/30%20*%20*%20*%20*"
```

## Architecture

### Handler Types

The application exports two handlers from src/index.ts:

1. **fetch** (src/fetch.ts): HTTP API endpoints using Hono with OpenAPI/Zod validation
2. **scheduled** (src/scheduled.ts): Cron jobs that run every 30 minutes and trigger workflows

### Custom Controller Pattern

**ScheduleController** (src/controllers/schedule.controller.ts):
- Registers cron job handlers with `.handler(schedule, handler)`
- Matches cron schedules at runtime

### Workflows (Cloudflare Workflows)

The application uses **Cloudflare Workflows** for orchestrating scraping tasks. Workflows provide:
- Built-in retry logic and error handling
- Idempotent operations with `step.do()`
- Native delays/sleeps with `step.sleep()` (no resource consumption)
- Automatic state persistence and resumability
- Better observability than queues

**Chunked Workflow Architecture:**

The scraping system uses a **coordinator pattern** to stay under Cloudflare's 1000 subrequest limit:

1. **Scheduled Coordinator** (src/scheduled.ts):
   - Triggered by cron every 30 minutes
   - Queries total pages for each event tier
   - Splits pages into chunks (configurable via `PAGES_PER_CHUNK`, default: 50)
   - Creates multiple workflow instances per tier using `createBatch()`
   - All workflow instances run in parallel

2. **ScrapeEventsWorkflow** (src/workflows.ts):
   - Accepts `tier`, `startPage`, and `endPage` parameters
   - Processes a specific page range (e.g., pages 1-50, 51-100, etc.)
   - Uses `step.do()` for idempotent fetch/parse/upsert operations
   - Rate limiting: 1s delay between pages
   - Each workflow stays well under the 1000 subrequest limit

**Example:** A tier with 1400+ events (~100 pages) creates ~2 workflow instances, each processing 50 pages in parallel.

**Configuration:**
- Adjust `EVENTS_PAGES_PER_CHUNK` or `NEWS_PAGES_PER_CHUNK` in src/scheduled.ts
- Smaller chunks = more workflows, safer limits
- Larger chunks = fewer workflows, more efficient (but closer to limits)

**Adding new workflows**:
- Workflow classes are in src/workflows/ (events.ts, news.ts)
- Export new workflows from src/workflows/index.ts
- Register workflow bindings in wrangler.jsonc
- See existing workflows for examples

### Web Scraping Flow

1. **Scheduled trigger** (every 30 min) → src/scheduled.ts
2. **Coordinator queries pages**: For each tier/category, queries total pages
3. **Chunk calculation**: Splits pages into chunks (50 for events, 30 for news)
4. **Batch workflow creation**: Creates multiple workflow instances using `createBatch()`
5. **Parallel execution**: All workflow instances run in parallel, each processing their page range
6. **Per workflow**: For each page in range: fetch HTML → parse data → upsert to D1
7. **Parser extraction**: Extract data from HTML using htmlparser2 + domhandler
8. **Idempotency**: All operations are idempotent and resumable via workflow steps

### Database Layer

- **Schema**: src/db/schema.ts (Drizzle ORM with SQLite)
- **Migrations**: src/db/migrations/ (generated by drizzle-kit)
- **Zod schemas**: src/db/zod.ts (generated from Drizzle schema using drizzle-zod)
- Access via `getDb(env.DB)` from src/db/index.ts

### Parsers

HTML parsers are in src/parsers/:
- **events/**: Event-specific parsers (title, dates, prize, tier, status, etc.)
- **news/**: News-specific parsers (title, published date, etc.)
- **shared/**: Reusable parsers (id, url, region)
- Each parser is a focused function (e.g., `getIdFromCard`, `getTitleFromCard`)
- Use DOM utilities from src/utils/dom.ts (querySelector, querySelectorAll, etc.)
- Main orchestrators: `parseEventsPage()` and `parseNewsPage()` in respective index.ts
- All parsers should have corresponding unit tests in tests/parsers/

### Path Aliases

Configured in tsconfig.json and vitest.config.ts:
- `~/` → `./src/`
- `@/` → `./tests/`

Always use `~/` imports for src files.

## Code Style

**Formatter**: Biome (biome.jsonc)
- Tabs for indentation (width: 4)
- Single quotes
- Trailing commas
- Line width: 90

**Key conventions**:
- Use generic array syntax: `Array<T>` not `T[]`
- Prefer early returns over deep nesting
- Use `console.info()` for logging, `console.error()` for errors

## API Response Format

All endpoints return:
```ts
{ data: T | null, error: { message: string } | null }
```

Validation errors use `z.prettifyError()` from Zod.

## Important Notes

- The project uses **Bun** as package manager (not npm/pnpm/yarn)
- Cloudflare Workers use Node.js compatibility mode for htmlparser2/domhandler
- Database uses Cloudflare D1 (SQLite)
- Scraping orchestration uses Cloudflare Workflows (configured in wrangler.jsonc)
- Cron triggers defined in wrangler.jsonc trigger workflows
- When adding new parsers, always add corresponding tests
- HTML structure changes on VLR.gg require parser updates
