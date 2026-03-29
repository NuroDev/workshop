# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

`@valor/database` is a shared Drizzle ORM schema package for a VALORANT esports data platform. It defines SQLite table schemas, relations, enums, and inferred TypeScript types. It does not contain queries, migrations, or database connection logic — those live in consuming packages/workers.

## Commands

| Command             | Description              |
| ------------------- | ------------------------ |
| `bun run build`     | Build with tsdown        |
| `bun run dev`       | Watch mode build         |
| `bun run typecheck` | TypeScript type checking |

No tests exist in this package currently.

## Architecture

### Export Structure

The package exposes four entry points (configured in `tsdown.config.ts` and `package.json` exports):

- `.` — re-exports everything (enums, schema, types)
- `./enums` — const arrays and their derived union types (`EventStatus`, `EventTier`, `MatchStatus`)
- `./schema` — Drizzle table definitions and relation declarations
- `./types` — Drizzle-inferred `Select`/`Insert` types for each table

### Schema & Relations

All tables use `drizzle-orm/sqlite-core`. The data model tracks VALORANT competitive matches:

- **events** → has many **matches**
- **matches** → belongs to event, references two **teams** (team1/team2 via named relations), has many **match_maps**
- **match_maps** → belongs to match, has many **player_match_map_stats** (unique on `matchId + mapNumber`)
- **player_match_map_stats** → belongs to match_map, player, and team (unique on `mapId + playerId`)
- **players** → belongs to team, has many stats
- **teams** → has many players, has many matches (as team1 or team2)

### Key Conventions

- Table primary keys use externally-provided IDs (`integer().primaryKey()`) except `match_maps` and `player_match_map_stats` which auto-increment.
- All tables have `createdAt`/`updatedAt` timestamp columns using `integer` mode with `$defaultFn(() => new Date())`.
- Enums are defined as `const` arrays in `src/enums.ts` with derived union types, then referenced in schema via Drizzle's `text({ enum: ... })`.
- CJS output is required alongside ESM because `drizzle-kit` needs CommonJS to import schemas.
