# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

`@valor/workflows` is a Cloudflare Workers Durable Objects Workflow package that provides an abstract `MatchTrackerEntrypoint` class for monitoring Valorant esports match lifecycle (upcoming → live → completed). Consumers subclass it and override lifecycle hooks (`onInit`, `onMatchStart`, `onMatchUpdate`, `onMatchComplete`, `onMatchDelayed`, `onMapChange`) to react to state transitions.

## Commands

Run from this package directory:

| Command             | Description                 |
| ------------------- | --------------------------- |
| `bun run build`     | Build with tsdown → `dist/` |
| `bun run dev`       | Watch mode rebuild          |
| `bun run typecheck` | `tsc --noEmit`              |

No tests exist yet. `vitest` is installed as a dev dependency.

## Architecture

### Core Pattern: Template Method

`MatchTrackerEntrypoint<Env>` extends Cloudflare's `WorkflowEntrypoint`. The `run()` method orchestrates the full lifecycle — subclasses only override hooks:

1. **Initial fetch** — Fetches match data from VLR.gg via `@valor/vlr-client`, parses with `@valor/parser`
2. **State routing** — Routes based on match status: upcoming (smart sleep), live (poll loop), completed (early exit)
3. **Poll loop** — Configurable interval polling with exponential backoff on failures, map change detection, and max iteration limits
4. **Stale detection** — Auto-exits if a "live" match's scheduled time is >1 day old

### Key Files

- **`src/constants.ts`** — `DEFAULT_MATCH_TRACKER_CONFIG` (6h max lifetime, 15s poll interval, 30m recently-passed threshold, 1d stale threshold)
- **`src/index.ts`** — `MatchTrackerEntrypoint` abstract class with all orchestration logic
- **`src/types.ts`** — `MatchTrackerContext`, `MapChangeContext`, `MatchTrackerResult`, `MatchTrackerConfig`, lifecycle hook interfaces
- **`src/utils.ts`** — `isMatchStale()` and `handleUpcomingMatch()` (smart sleep logic based on scheduled time vs now)

### Internal Dependencies

- `@valor/parser` — Parses raw HTML into structured `Match` objects (returns `Result` type via `better-result` — use `.isErr()`/`.value`, not try/catch)
- `@valor/vlr-client` — Hono RPC client for fetching match HTML from VLR.gg

### Design Details

- **Soft fetch** (`_fetchMatchDataSoft`) allows graceful degradation during transient VLR.gg outages — returns `null` instead of throwing
- **Early exit optimization** — If only `onMatchStart` is hooked (no `onMatchUpdate`/`onMatchComplete`/`onMapChange`), skips the entire poll loop
- **Smart sleep for upcoming matches** — Sleeps until scheduled time if future, polls immediately if recently passed, slow-polls (5m) if long past
- **Consecutive failure limit** — Poll loop exits after 5 consecutive fetch failures to avoid infinite retries
- **Map change detection** — Counts "active maps" by checking if either team has a non-null score; this is a heuristic
- Hooks are guarded with flags (`startCalled`, `delayedCalled`) to prevent double-invocation
- `cloudflare:workers` is the only external (non-bundled) dependency in the build

### Build Output

ESM-only: `dist/index.mjs` + `dist/index.d.mts`. Configured in `tsdown.config.ts`.
