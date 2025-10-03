# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Valor is an unofficial API for VLR.gg (Valorant esports statistics website), built as a Cloudflare Worker using Hono framework. The project scrapes HTML from VLR.gg and exposes structured data via a RESTful API with OpenAPI documentation.

## Architecture

The project is a **Bun monorepo** with three main workspaces:

- **`packages/parser`**: HTML parsing logic using htmlparser2 and domutils. Contains parsers for events, matches, news, rankings, and stats.
- **`packages/schema`**: Zod schemas defining the data structures and API contracts using @hono/zod-openapi.
- **`workers/api`**: Cloudflare Worker that implements the HTTP API using Hono. Fetches HTML from VLR.gg, parses it using @valor/parser, validates with @valor/schema, and returns JSON.

### Data Flow

1. API route in `workers/api/src/index.ts` receives request
2. Constructs VLR.gg URL and fetches HTML
3. Passes HTML to appropriate parser function from `@valor/parser`
4. Parser uses DOM utilities to extract data from HTML
5. Data is validated against Zod schemas from `@valor/schema`
6. API returns JSON response with `{ data, error }` shape

## Common Commands

### Development
```bash
# Install dependencies
bun install

# Run all workspaces in dev mode (watches for changes)
bun run dev

# Run specific workspace in dev mode
bun run --filter @valor/parser dev
bun run --filter @worker/api dev

# Start API worker locally
cd workers/api && bun run start
```

### Building
```bash
# Build all packages
bun run build

# Build specific package
bun run --filter @valor/parser build
```

### Testing
```bash
# Run all tests
bun test

# Run tests for specific package
cd packages/parser && bun test
cd workers/api && bun test

# Run specific test file
bun test packages/parser/tests/events.test.ts
```

### Linting & Formatting
```bash
# Check code quality (Biome)
bun run check

# Auto-fix linting issues
bun run lint

# Format code
bun run format
```

### Cloudflare Deployment
```bash
# Generate TypeScript types for Cloudflare bindings
bun run cf-typegen

# Deploy to Cloudflare (from workers/api)
cd workers/api && bun run deploy
```

## Code Style

- **Formatter**: Biome with tabs (width 4), 90 character line width
- **Quotes**: Single quotes for JS/TS, semicolons always
- **Arrow functions**: Always use parentheses
- **Imports**: Automatically organized by Biome
- **TypeScript**: Strict mode enabled

## Parser Implementation Notes

When adding new parsers in `packages/parser/src`:

1. Parser functions take HTML string and return parsed data array
2. Use DOM utilities from `packages/parser/src/utils/dom.ts` for element traversal and text extraction
3. All parsers rely on specific VLR.gg HTML structure (class names like `wf-card`, `event-item`, etc.)
4. Add comprehensive unit tests in `packages/parser/tests/` that test edge cases and missing fields
5. Export the parser function from `packages/parser/src/index.ts`

## Schema Guidelines

When modifying schemas in `packages/schema/src/index.ts`:

- Use `z.openapi()` to add OpenAPI metadata (title, description)
- URLs should use `z.url()` for validation
- Use enum types for fixed value sets (see `RankingsRegionEnum`, `StatsRegionEnum`)
- Optional fields use `.optional()`, defaults use `.default(value)`
- Coercion with `z.coerce` for query parameters that come as strings

## API Worker Structure

The API in `workers/api/src/index.ts`:

- Uses `OpenAPIHono` from @hono/zod-openapi for route definition and validation
- All responses follow `{ data: T | null, error: { message: string } | null }` pattern
- Invalid region params return 404 via custom `defaultHook`
- Scalar API documentation UI available at root path (`/`)
- OpenAPI spec available at `/spec.json`
- Environment-specific config in `wrangler.jsonc` (development/production)

## Testing Patterns

- Use Bun's test runner (`bun:test`)
- Parser tests: Mock HTML strings and verify parsed output structure
- API tests: Use `testClient` from `hono/testing` to test routes
- Snapshot testing available for stable API responses
