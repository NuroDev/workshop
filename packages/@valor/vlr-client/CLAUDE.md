# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

`@valor/vlr-client` is a type-safe HTTP client for the VLR.gg Valorant esports API. It uses Hono's `hc` client with Zod-validated route definitions to provide fully typed request/response handling.

## Commands

| Command             | Description                               |
| ------------------- | ----------------------------------------- |
| `bun run build`     | Build with tsdown (ESM output to `dist/`) |
| `bun run dev`       | Watch mode build                          |
| `bun run test`      | Run tests with Vitest                     |
| `bun run typecheck` | TypeScript type checking                  |

Run a single test file: `bunx vitest run __tests__/client.test.ts`

## Architecture

```
src/
├── index.ts       # Exports typed Hono client instance via hc<Router>()
├── constants.ts   # BASE_URL and DEFAULT_HEADERS for vlr.gg
└── router.ts      # Hono route definitions with Zod validators (defines the API schema)
```

**Two package exports:**

- Default (`@valor/vlr-client`): The typed client instance
- Constants (`@valor/vlr-client/constants`): `BASE_URL` and `DEFAULT_HEADERS`

**Key pattern:** `router.ts` defines Hono routes purely as a type schema — it's never used as an actual server. The `Router` type is extracted and passed to `hc<Router>()` in `index.ts` to create a typed client.

## API Routes

- `GET /matches` — list matches (optional `page` query)
- `GET /matches/results` — list match results (optional `page` query)
- `GET /:id` — single match by ID
- `GET /:id/:slug` — match by ID and slug

## Testing

Tests use **MSW** (Mock Service Worker) to intercept HTTP requests. The test file at `__tests__/client.test.ts` mocks vlr.gg responses and covers success paths, pagination, 404/500 errors, and network failures.

## Monorepo Context

Part of the `@valor` package family — a data pipeline for Valorant esports:

```
vlr-client (fetches raw data) → parser (parses HTML) → database (stores structured data)
                                       ↑
                                 workflows (orchestrates)
```

## Key Dependencies

- **better-result**: Result type for error handling
- **hono** + **@hono/zod-validator**: Route typing and validation
- **msw** (dev): Mock HTTP layer in tests
- **zod**: Schema definitions for route params/queries

## Path Alias

`~/*` maps to `./src/*` (configured in `tsconfig.json` and `vitest.config.ts`).
