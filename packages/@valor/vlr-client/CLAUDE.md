# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

`@valor/vlr-client` is a type-safe HTTP client for the VLR.gg Valorant esports API. It uses `untypeable` to provide a zero-bundle-overhead typed client that returns raw `Response` objects.

## Commands

| Command                 | Description                                                                                                           |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `bun run build`         | Build with tsdown (ESM + `.d.mts` types to `dist/`, two entry points: `index` and `constants` via `tsdown.config.ts`) |
| `bun run dev`           | Watch mode build                                                                                                      |
| `bun run test`          | Run tests with Vitest                                                                                                 |
| `bun run test:coverage` | Run tests with v8 coverage                                                                                            |
| `bun run typecheck`     | TypeScript type checking                                                                                              |

Run a single test file: `bunx vitest run __tests__/client.test.ts`

## Architecture

```
src/
├── index.ts       # Exports typed client via createTypeLevelClient<Router>()
├── constants.ts   # BASE_URL and DEFAULT_HEADERS for vlr.gg
└── router.ts      # untypeable route definitions (defines the API schema)
```

**Two package exports:**

- Default (`@valor/vlr-client`): The typed client instance
- Constants (`@valor/vlr-client/constants`): `BASE_URL` and `DEFAULT_HEADERS`

**Key pattern:** `router.ts` defines routes using `initUntypeable()` — purely type-level, zero runtime. The `Router` type is passed to `createTypeLevelClient<Router>()` in `index.ts` which handles path param interpolation and query string construction.

**Client usage:**

```typescript
const response = await client('/matches', { page: '2' });
const response = await client('/:id/:slug', { id: '123', slug: 'foo' });
```

Path params (`:id`, `:slug`) are interpolated into the URL; remaining params become query string parameters. All routes return a raw `Response` — the client does no error handling or response parsing; callers must check `Response.ok` / `.status` themselves.

**Parameter mapping gotcha:** The `region` and `tier` query params for `/events` are silently mapped from human-friendly names (e.g., `'emea'`, `'s-tier'`) to VLR.gg numeric codes via `PARAM_CODE_MAP` in `index.ts` and lookup tables (`EVENT_REGION_CODES`, `EVENT_TIER_CODES`) in `constants.ts`.

## API Routes

- `GET /events` — list events (optional `page`, `region`, `tier` query)
- `GET /event/:id/:slug` — single event by ID and slug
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

- **untypeable**: Type-level client with zero bundle overhead
- **msw** (dev): Mock HTTP layer in tests

## Path Alias

`~/*` maps to `./src/*` (configured in `tsconfig.json` and `vitest.config.ts`).
