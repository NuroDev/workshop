# Architecture

## What this worker does

Valor is a Cloudflare Worker that tracks Valorant esports matches from VLR.gg and posts Discord webhook notifications when tracked matches start and complete. It is **not** an HTTP API — `src/index.ts` exports only `scheduled`, no `fetch` handler, no database, no routes.

## Components

- `src/index.ts` — entry point. Defines `MatchTrackerWorkflow` via the local `defineMatchTracker` factory, wires the Discord embed hooks, exports `scheduled`.
- `src/scheduled.ts` — `ScheduleController` instance from `@workers/utils` registering the hourly cron task.
- `src/utils/matches.ts` — `scheduleMatches()`: fetches the VCT events allow-set, fetches the match list, filters to valid live/upcoming matches in the allowed events, and dispatches workflow instances via `env.MATCH_TRACKER.createBatch`.
- `src/utils/match-tracker.ts` — `defineMatchTracker(options)` factory returning a `WorkflowEntrypoint` class. Owns the polling state machine.
- `src/utils/match-tracker-helpers.ts` — pure helpers used by the workflow (e.g. status transitions, soft fetch wrapper).
- `src/utils/discord.ts` — `buildMatchStartEmbed`, `buildMatchCompleteEmbed`, `sendDiscordEmbed`.

## Request flow (cron only)

```
cron (0 * * * *)
  → ScheduleController dispatches the matching task
  → scheduleMatches({ tier: 'vct', limit: 3 })
      → fetch /events?tier=vct, build allowed event-name set
      → fetch /matches, parse, filter (valid teams, live/upcoming, in allowed events)
      → env.MATCH_TRACKER.createBatch(...)  // dispatches workflow instances
```

The `cron` query param on `wrangler dev --test-scheduled` **must match** a registered schedule string exactly — `ScheduleController` no-ops (with a `console.warn`) on unregistered crons.

The default tier is **VCT only** — Challengers (VCL), Game Changers, T3, etc. are excluded by filtering against the events list. Pass `{ tier: null }` to `scheduleMatches` to dispatch any live/upcoming match regardless of tier.

## Workflow state machine

`defineMatchTracker(options)` is a **local factory** — it returns a `WorkflowEntrypoint` class. This worker is the one that _defines_ the workflow; it is not imported from a shared package.

Key behaviours:

- **Polling loop** uses `step.do(`fetch-${i}`, ...)` and `step.sleep(`poll-${i}`, interval)` per iteration — step IDs **must stay unique per iteration** or workflow replay breaks.
- **Smart upcoming sleep**: if the match is scheduled in the future, the workflow uses `step.sleepUntil` to skip to the start time rather than busy-polling.
- **Defaults**: 15s poll interval, 6h max lifetime → `maxPollIterations = floor((6h) / 15s) = 1440`. The `wrangler.jsonc` workflow `limits.steps` is set to `25000` to comfortably cover this.
- **Stale detection**: a `live` match still showing as such >24h after its scheduled start exits with `status: 'stale'`.
- **Soft fetch**: in-loop fetches use `_fetchMatchDataSoft` which swallows errors. After `MAX_CONSECUTIVE_FAILURES = 5` consecutive null fetches, the workflow exits with `status: 'max_poll_overrun'`.
- **Hooks** (`onStart`, `onComplete`, `onRoundUpdate`, `onDelayed`) each fire **at most once** per workflow instance (round update fires per round). Wired in `src/index.ts` to send Discord embeds.

## Discord embeds

Both embeds use the VLR.gg author block (event logo + name), brand colour `0xfe5360`, and link back to the match page.

- **Match start** (`buildMatchStartEmbed`): footer "Match Started", fields for best-of, scheduled time (`<t:unix:F>`), a `Stream` link, patch, and a per-map row showing the map name. Sent with `pingHere: true` so the channel `@here`s. The `Stream` field renders the first `twitch.tv` stream from `match.streams` as a markdown link, and is omitted when there is no Twitch stream.
- **Match complete** (`buildMatchCompleteEmbed`): footer "Match Complete", fields show team scores side-by-side and a per-map row with `13-2`-style scoreline. No ping.

`sendDiscordEmbed` POSTs the payload to `DISCORD_WEBHOOK_URL` and logs (does not throw) on non-2xx responses or network failures.

## Cloudflare bindings

Defined in `wrangler.jsonc`, typed in `worker-configuration.d.ts` (regenerate with `pnpm cf-typegen` after binding changes):

- `DISCORD_WEBHOOK_URL` — required secret (declared under `secrets.required`).
- `MATCH_TRACKER` — Workflow binding for `MatchTrackerWorkflow` (workflow name `valor-match-tracker`, `limits.steps: 25000`).

There is **no** `API_TOKEN`, `DB`, or `RATE_LIMITER` binding.

## Triggers

- Hourly cron `0 * * * *` only. No queues, no Durable Objects, no fetch handler.

## Internal dependencies

- `@workers/utils` — provides `ScheduleController` (cron router).
- `@vlr-gg/parser` — HTML parser for VLR.gg pages (`parseMatch`, `parseMatches`, `parseEvents`); returns `Result` types from `better-result`. Errors are surfaced by calling `.isErr()` and throwing `result.error` so the workflow's retry mechanism can catch them.
- `@vlr-gg/vlr-client` — typed HTTP client for VLR.gg endpoints (`/`, `/:id`, `/events`, `/matches`).

## VLR.gg quirks

The `data-utc-ts` attribute on match pages is **mislabeled** — it actually contains US Eastern time, not UTC. The parser handles this; don't "fix" it by treating it as UTC.

## Path aliases

- `~/*` → `./src/*` (tsconfig + vitest config — works).
- `@/*` → `./tests/*` in `vitest.config.ts` only — **broken** (the directory is `__tests__/`). Use relative imports from test files.
