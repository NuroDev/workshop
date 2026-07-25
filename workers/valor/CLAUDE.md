# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

**Valor** is a Cloudflare Worker that tracks VCT (Valorant esports) matches from VLR.gg and posts Discord webhook notifications: match start (edited in place into a live scoreboard as rounds complete), per-map summaries, and match complete/forfeit. It runs entirely from Workflows — an hourly cron-triggered `MatchDiscoveryWorkflow` plus a per-match `MatchTrackerWorkflow`. There is no HTTP surface, no database, and no fetch/scheduled handler.

## Critical rules

- **No request handlers**: `src/index.ts` exports the two workflow classes plus an empty `export default {}` (the empty default keeps wrangler in module format — do not remove it). Do not add HTTP routes here — start a different worker.
- **Discovery is a cron Workflow, not a `scheduled` handler**: the hourly `0 * * * *` cron is set via `schedules` on the `MATCH_DISCOVERY` workflow binding in `wrangler.jsonc`. `step.do()` returns are JSON-serialized, so pass plain values across step boundaries (the event-name allow-set is a `string[]`, not a `Set`).
- **Step IDs must be unique per iteration**: the workflow polling loop uses `fetch-${i}` / `poll-${i}`. Reusing a step ID across replays breaks the workflow.
- **VLR.gg `data-utc-ts` is mislabelled** — it is US Eastern time, not UTC. The parser handles it; don't "fix" it.
- **Errors from `@vlr-gg/parser` and `@vlr-gg/vlr-client` return `Result`s** — call `.isErr()` and throw `result.error` so the workflow's retry mechanism catches them.
- **`@/*` alias is broken in tests** — `vitest.config.ts` points it at `tests/` but the directory is `__tests__/`. Use relative imports. (`~/*` → `src/*` works.)
- **Run `check` / `format` / `lint` from the monorepo root**, not this directory.

## Commands

| Command           | Description                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `pnpm cf-typegen` | Regenerate `worker-configuration.d.ts`                                                   |
| `pnpm deploy`     | Deploy to Cloudflare                                                                     |
| `pnpm dev`        | Local dev with `wrangler dev`                                                            |
| `pnpm test`       | Run vitest once                                                                          |
| `pnpm test:watch` | Run vitest in watch mode                                                                 |
| `pnpm typecheck`  | Type-check via **`tsc`** (TypeScript native compiler), against tsconfig + tests tsconfig |

### Triggering discovery locally

With `wrangler dev` running, fire a discovery run manually (there is no `scheduled` endpoint):

```sh
wrangler workflows trigger valor-match-discovery
```

## Bindings

- `DISCORD_WEBHOOK_URL` — required secret (`wrangler secret put` in prod, `.dev.vars` locally).
- `OPS_WEBHOOK_URL` — optional secret for abnormal-exit alerts; typed via `src/env.d.ts` (wrangler `secrets` config can only declare required ones). Falls back to `console.warn` when unset.
- `MATCH_DISCOVERY` — Workflow binding for `MatchDiscoveryWorkflow`; carries the hourly `schedules` cron.
- `MATCH_TRACKER` — Workflow binding for `MatchTrackerWorkflow`.

## Plans

- [Architecture](./plans/architecture.md) — components, scheduled flow, workflow state machine, Discord embeds, bindings, internal `@vlr-gg/*` deps.
- [Roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions.
- [Testing](./plans/testing.md) — Vitest + Miniflare, MSW, fixtures, workflow introspection.
- [Decisions](./plans/decisions.md) — architectural decisions log.
