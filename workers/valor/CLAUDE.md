# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

**Valor** is a Cloudflare Worker that tracks Valorant esports matches from VLR.gg. It is **not** an HTTP API — it has no routes, no database, and no fetch handler. It runs entirely from a scheduled cron and a Workflow.

- **Trigger**: Hourly cron (`0 * * * *`) → `scheduleMatches()` discovers VCT live/upcoming matches and dispatches `MatchTrackerWorkflow` instances (default cap: 3 per run).
- **Workflow**: `MatchTrackerWorkflow` polls a single match through its lifecycle (`upcoming → live → completed`) and fires Discord webhook notifications on `onStart` / `onComplete`.
- **No fetch handler**: `src/index.ts` exports only `scheduled` — there is no HTTP surface.

## Commands

| Command              | Description                                                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `bun run cf-typegen` | Regenerate `worker-configuration.d.ts`                                                                                        |
| `bun run deploy`     | Deploy to Cloudflare                                                                                                          |
| `bun run dev`        | Local dev with `wrangler dev --test-scheduled` (see below)                                                                    |
| `bun run test`       | Run vitest once                                                                                                               |
| `bun run test:watch` | Run vitest in watch mode                                                                                                      |
| `bun run typecheck`  | Type-check via **`tsgo`** (TypeScript native compiler), not `tsc`. Checks both `tsconfig.json` and `__tests__/tsconfig.json`. |

Run `bun run check`, `bun run format`, and `bun run lint` from the **monorepo root**, not this directory.

### Triggering the cron locally

`wrangler dev --test-scheduled` exposes a `/cdn-cgi/handler/scheduled` endpoint. To fire the hourly task manually:

```sh
curl "http://localhost:8787/cdn-cgi/handler/scheduled?cron=0+*+*+*+*"
```

The `cron` query param **must match** a registered schedule string exactly — `ScheduleController` no-ops (with a `console.warn`) on unregistered crons.

## Architecture

### Scheduled flow

```
cron (0 * * * *)
  → ScheduleController dispatches the matching task
  → scheduleMatches({ tier: 'vct', limit: 3 })
      → fetch /events?tier=vct, build allowed event-name set
      → fetch /matches, parse, filter (valid teams, live/upcoming, in allowed events)
      → env.MATCH_TRACKER.createBatch(...)  // dispatches workflows
```

The default tier is **VCT only** — Challengers (VCL), Game Changers, T3, etc. are excluded by filtering against the events list. Pass `{ tier: null }` to `scheduleMatches` to dispatch any live/upcoming match regardless of tier.

### Workflow state machine (`src/utils/match-tracker.ts`)

`defineMatchTracker(options)` is a **local factory** — it returns a `WorkflowEntrypoint` class. This worker is the one that _defines_ the workflow; it is not imported from a shared package. `src/index.ts` calls the factory and exports the result as `MatchTrackerWorkflow`.

Key behaviors to know before editing:

- **Polling loop** uses `step.do(`fetch-${i}`, ...)` and `step.sleep(`poll-${i}`, interval)` per iteration — step IDs **must stay unique per iteration** or workflow replay breaks.
- **Smart upcoming sleep**: if the match is scheduled in the future, the workflow uses `step.sleepUntil` to skip to the start time rather than busy-polling.
- **Defaults**: 15s poll interval, 6h max lifetime → `maxPollIterations = floor((6h) / 15s) = 1440`. The `wrangler.jsonc` workflow `limits.steps` is set to `25000` to comfortably cover this.
- **Stale detection**: a `live` match still showing as such >24h after its scheduled start exits with `status: 'stale'`.
- **Soft fetch**: in-loop fetches use `_fetchMatchDataSoft` which swallows errors. After `MAX_CONSECUTIVE_FAILURES = 5` consecutive null fetches, the workflow exits with `status: 'max_poll_overrun'`.
- **Hooks** (`onStart`, `onComplete`, `onRoundUpdate`, `onDelayed`) each fire **at most once** per workflow instance (round update fires per round). Wired in `src/index.ts` to send Discord embeds.

### Internal dependencies

- `@nurodev/worker-utils` — provides `ScheduleController` (cron router)
- `@valor/parser` — HTML parser for VLR.gg pages (`parseMatch`, `parseMatches`, `parseEvents`); returns `Result` types from `better-result`
- `@valor/vlr-client` — typed HTTP client for VLR.gg endpoints (`/`, `/:id`, `/events`, `/matches`)

### VLR.gg quirk

The `data-utc-ts` attribute on match pages is **mislabeled** — it actually contains US Eastern time, not UTC. The parser handles this; don't "fix" it by treating it as UTC.

## Cloudflare Bindings

Defined in `wrangler.jsonc`, typed in `worker-configuration.d.ts` (regenerate with `bun run cf-typegen` after binding changes):

- `DISCORD_WEBHOOK_URL` — required secret (declared in `wrangler.jsonc` under `secrets.required`)
- `MATCH_TRACKER` — Workflow binding for `MatchTrackerWorkflow`

There is **no** `API_TOKEN`, `DB`, or `RATE_LIMITER` binding.

## Environment Setup

There is no `.example.env`. The single required secret is `DISCORD_WEBHOOK_URL`:

- **Local dev**: create `.dev.vars` with `DISCORD_WEBHOOK_URL=...` (the test config injects a placeholder for tests)
- **Production**: `wrangler secret put DISCORD_WEBHOOK_URL`

## Testing

- **Runner**: Vitest via `@cloudflare/vitest-pool-workers` (Miniflare)
- **HTTP mocking**: MSW. `__tests__/setup.ts` calls `server.listen({ onUnhandledRequest: 'bypass' })` and resets handlers between tests. There is **no** D1 setup — there is no database.
- **Workflow tests**: use `introspectWorkflowInstance` from `cloudflare:test` plus `env.MATCH_TRACKER.create({ id, params })`. Use `instance.modify(m => m.disableRetryDelays())` when asserting on errored states to avoid waiting through real retry backoff.
- **Scheduled tests**: invoke `scheduled.scheduled(controller, env, ctx)` directly with a fake `ScheduledController` object.
- **Parser fixtures**: workflow tests import HTML via Vite's `?raw` suffix from `packages/@valor/parser/__tests__/fixtures/`.

### Gotcha: `@` alias is broken in tests

`vitest.config.ts` defines `'@': path.resolve(__dirname, 'tests')` but the actual directory is `__tests__/`. The `@/*` alias does not resolve. Use relative imports from test files. (`~/*` → `src/*` works correctly.)

## Path Aliases

- `~/*` → `./src/*` (tsconfig + vitest config — works)
- `@/*` → `./tests/*` in `vitest.config.ts` only — **broken**, see above

## Conventions

- Step IDs in the polling loop are `fetch-${i}` / `poll-${i}` — keep them unique per iteration.
- Logging uses `console.debug` / `console.warn` with a `[MatchTracker:<id>]` or `[scheduled]` prefix. Observability + logs are enabled in `wrangler.jsonc`.
- Errors from parser/client return `Result` types — call `.isErr()` and throw `result.error` to surface to the workflow's retry mechanism.
