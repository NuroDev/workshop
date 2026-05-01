# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

`@valor/parser` is an HTML scraping library that parses VLR.gg (Valorant esports) pages into structured TypeScript data. It uses `htmlparser2` + `domhandler` for DOM parsing with a custom lightweight query engine (no CSS selector library dependency).

## Commands

| Command                                                 | Description                            |
| ------------------------------------------------------- | -------------------------------------- |
| `bun run build`                                         | Build with tsdown (outputs to `dist/`) |
| `bun run test`                                          | Run all tests once via Vitest          |
| `bun run test:watch`                                    | Run tests in watch mode                |
| `bun run test:coverage`                                 | Run tests with coverage report         |
| `bun run typecheck`                                     | Type check via `tsgo --noEmit`         |
| `bun vitest run __tests__/parsers/match-detail.test.ts` | Run a single test file                 |

## Architecture

### Dual entry points

- `@valor/parser` → `src/index.ts` — exports only the four `parse*` functions. DOM utilities are internal.
- `@valor/parser/types` → `src/types.ts` — barrel that re-exports per-domain type modules from `src/types/` (`event`, `events`, `match`, `matches`, `team`). Separate entry so consumers can import types without pulling in parser code.

### Parser pipeline

Raw HTML → `parseHtml()` (htmlparser2) → custom `querySelector`/`querySelectorAll` → extract data → `Result<T, Error>` (from `better-result`)

All parser functions return `Result` types, never throw.

### Custom DOM utilities (`src/utils/dom.ts`)

Instead of a full CSS selector engine, this package implements its own `querySelector`/`querySelectorAll` that supports a subset: `tag.class1.class2#id[attr="val"]`. **No descendant selectors** — for nested queries, chain multiple `querySelector` calls.

### Key parsers

- **`parseMatch(html, matchId, slug?)`** — Parses a match detail page: header (teams, scores, status, event info, patch, schedule), per-map results (scores, half-side breakdowns, overtime), and per-player stats (ACS, K/D/A, KAST, ADR, etc.)
- **`parseMatches(html)`** — Parses the match list/results page into an array of match summaries
- **`parseEvent(html, eventId, slug?)`** — Parses an event detail page: title, status, dates, prize pool, region, series/stages, and logo
- **`parseEvents(html)`** — Parses the event list page into an array of event summaries

### Shared utilities (`src/utils/shared.ts`)

- `normalizeUrl` — Resolves protocol-relative and site-relative URLs using `BASE_URL` from `@valor/vlr-client`
- `parseVlrTimestamp` — Converts VLR's `data-utc-ts` values (actually US Eastern time, not UTC) to true UTC ISO strings, handling EST/EDT correctly
- `parseEventStatus` / `parseMatchStatus` — Parse status text into typed enums
- `parseEventDateRange` — Handles two date formats (detail page with full years vs list page with em-dash and inferred year)
- `parseEventPrize` — Parses prize amounts including TBD, single currency, and dual currency with local conversion
- `extractRegionFromFlag` — Extracts region code from flag element CSS class

### Workspace dependencies

- **`@valor/vlr-client`** — provides `BASE_URL` constant for URL normalization. The only workspace runtime dep.

## Testing

Tests use **Vitest** with saved HTML fixture files in `__tests__/fixtures/html/`. Fixtures are imported as raw strings via `?raw` suffix (configured in `__tests__/env.d.ts`).

### Drift detection tests (`__tests__/drift/`)

These tests compare saved HTML snapshots against live VLR.gg pages to detect when the site's HTML structure changes. They verify that CSS selectors the parsers depend on are still present. **Skipped when offline.** Snapshot files live in `__tests__/fixtures/html/snapshots/`. Selector expectations are defined in `__tests__/drift/selectors.ts`.

### Path alias

`~/` maps to `src/` — configured in both `tsconfig.json` (paths) and `vitest.config.ts` (resolve alias).
