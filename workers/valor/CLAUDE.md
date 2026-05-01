# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

**Valor** is a Cloudflare Worker that tracks VCT (Valorant esports) matches from VLR.gg and posts Discord webhook notifications on match start / complete. It runs entirely from an hourly cron + a per-match `MatchTrackerWorkflow` — there is no HTTP surface, no database, and no fetch handler.

## Critical rules

- **No fetch handler**: `src/index.ts` exports only `scheduled`. Do not add HTTP routes here — start a different worker.
- **Step IDs must be unique per iteration**: the workflow polling loop uses `fetch-${i}` / `poll-${i}`. Reusing a step ID across replays breaks the workflow.
- **VLR.gg `data-utc-ts` is mislabelled** — it is US Eastern time, not UTC. The parser handles it; don't "fix" it.
- **Errors from `@vlr-gg/parser` and `@vlr-gg/vlr-client` return `Result`s** — call `.isErr()` and throw `result.error` so the workflow's retry mechanism catches them.
- **`@/*` alias is broken in tests** — `vitest.config.ts` points it at `tests/` but the directory is `__tests__/`. Use relative imports. (`~/*` → `src/*` works.)
- **Run `check` / `format` / `lint` from the monorepo root**, not this directory.

## Commands

| Command              | Description                                                                               |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `bun run cf-typegen` | Regenerate `worker-configuration.d.ts`                                                    |
| `bun run deploy`     | Deploy to Cloudflare                                                                      |
| `bun run dev`        | Local dev with `wrangler dev --test-scheduled`                                            |
| `bun run test`       | Run vitest once                                                                           |
| `bun run test:watch` | Run vitest in watch mode                                                                  |
| `bun run typecheck`  | Type-check via **`tsgo`** (TypeScript native compiler), against tsconfig + tests tsconfig |

### Triggering the cron locally

`wrangler dev --test-scheduled` exposes `/cdn-cgi/handler/scheduled`. The `cron` query param **must match** a registered schedule string exactly:

```sh
curl "http://localhost:8787/cdn-cgi/handler/scheduled?cron=0+*+*+*+*"
```

## Bindings

- `DISCORD_WEBHOOK_URL` — required secret (`wrangler secret put` in prod, `.dev.vars` locally).
- `MATCH_TRACKER` — Workflow binding for `MatchTrackerWorkflow`.

## Plans

- [Architecture](./plans/architecture.md) — components, scheduled flow, workflow state machine, Discord embeds, bindings, internal `@vlr-gg/*` deps.
- [Roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions.
- [Testing](./plans/testing.md) — Vitest + Miniflare, MSW, fixtures, workflow introspection.
- [Decisions](./plans/decisions.md) — architectural decisions log.
