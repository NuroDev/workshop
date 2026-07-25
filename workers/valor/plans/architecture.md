# Architecture

## What this worker does

Valor is a Cloudflare Worker that tracks Valorant esports matches from VLR.gg and posts Discord webhook notifications when tracked matches start and complete. It is **not** an HTTP API — `src/index.ts` exports two `WorkflowEntrypoint` classes (`MatchDiscoveryWorkflow`, `MatchTrackerWorkflow`) and an empty default handler; no `fetch` or `scheduled` handler, no database, no routes.

## Components

- `src/index.ts` — entry point. Re-exports the two workflow classes from `src/workflows/`. The empty `export default {}` keeps wrangler building in **module** format (required for the workflow class exports).
- `src/workflows/match-discovery.ts` — `MatchDiscoveryWorkflow`, a `WorkflowEntrypoint` triggered hourly by the `schedules` cron on its `MATCH_DISCOVERY` binding. Runs discovery as three independently-retrying steps: `fetch-event-names` → `select-matches` → `dispatch-trackers`.
- `src/workflows/match-tracker.ts` — `MatchTrackerWorkflow`, a `WorkflowEntrypoint` that owns the per-match polling state machine and posts the Discord embeds inline. Tuning lives in module-level constants; no factory/options layer.
- `src/utils/matches.ts` — discovery building blocks: `fetchTierEventNames()` (VCT events allow-set), `selectTrackableMatches()` (fetch + filter the match list to serializable dispatch targets), `dispatchTrackers()` (`env.MATCH_TRACKER.createBatch`, resolves each target's instance id first: active/finished trackers are skipped, dead (errored/terminated) ones are re-seeded under a `-r<n>` suffix up to `MAX_TRACKER_SEEDS = 3` slots, no-op on an empty set). `scheduleMatches()` is a thin composition of the three.
- `src/utils/match-tracker-helpers.ts` — pure helpers used by `MatchTrackerWorkflow` (round counting, stale detection, smart upcoming-match sleep).
- `src/utils/discord.ts` — embed builders (`buildMatchStartEmbed`, `buildLiveScoreboardEmbed`, `buildMapCompleteEmbed`, `buildMatchCompleteEmbed`) and webhook transport (`sendDiscordEmbed`, `editDiscordEmbed`, `sendOpsMessage`).

## Request flow (cron only)

```
cron schedule (0 * * * *) on the MATCH_DISCOVERY binding
  → a new MatchDiscoveryWorkflow instance is created automatically
  → step 'fetch-event-names': fetch /events?tier=vct, build allowed event-name list
  → step 'select-matches':    fetch /matches, parse, filter (valid teams, live/upcoming, in allowed events)
  → step 'dispatch-trackers': env.MATCH_TRACKER.createBatch(...)  // dispatches tracker instances
```

Each step retries independently, so a transient VLR.gg outage at the top of the hour no longer drops the whole discovery run.

Trigger a run locally with `wrangler workflows trigger valor-match-discovery` (the worker no longer has a `scheduled` handler to hit).

The default tier is **VCT only** — Challengers (VCL), Game Changers, T3, etc. are excluded by filtering against the events list. Pass `{ tier: null }` to `scheduleMatches` to dispatch any live/upcoming match regardless of tier.

## Workflow state machine

`MatchTrackerWorkflow` (`src/workflows/match-tracker.ts`) is a plain `WorkflowEntrypoint` — `run()` does the initial fetch + initial-state handling, then delegates to a private `_pollLoop`. Tuning is hardcoded in module-level constants (`INTERVAL_MS`, `MAX_LIFETIME_HOURS`, etc.); there is no factory or options layer.

Key behaviours:

- **Polling loop** uses `step.do(`fetch-${i}`, ...)` and `step.sleep(`poll-${i}`, INTERVAL_MS)` per iteration — step IDs **must stay unique per iteration** or workflow replay breaks. Per-transition step IDs are suffixed `initial` or the iteration index (`hook-start-${i}`, `check-delayed-${i}`, …).
- **Smart upcoming sleep**: if the match is scheduled in the future, the workflow uses `step.sleepUntil` to skip to the start time rather than busy-polling.
- **Constants**: 30s poll interval, 6h max lifetime → `MAX_POLL_ITERATIONS = floor((6h) / 30s) = 720`. The `wrangler.jsonc` workflow `limits.steps` is set to `25000` to comfortably cover this.
- **Stale detection**: a `live` match still showing as such >24h after its scheduled start exits with `status: 'stale'`.
- **Soft fetch**: in-loop fetches use `_fetchMatchDataSoft` which swallows errors and surfaces any upstream `Retry-After` (as `retryAfterMs`); the loop then sleeps `max(Retry-After, interval)` capped at 5 minutes instead of the fixed interval. After `MAX_CONSECUTIVE_FAILURES = 5` consecutive null fetches, the workflow exits with `status: 'max_poll_overrun'`.
- **Terminal statuses**: the parser now reports `forfeited` and `cancelled`. Forfeited matches post the complete embed (footer "Match Forfeited") and exit `status: 'forfeited'`; cancelled matches exit `status: 'cancelled'` with an ops note and no fan-facing embed.
- **Transitions**: `_onStart` / `_onComplete` / `_onDelayed` / `_onRoundUpdate` / `_onMapComplete` each wrap a `step.do` so they fire **at most once** (round update fires per round). `_onStart` posts the match-start embed with an `@here` ping and returns the created **message id** (`?wait=true`); `_onRoundUpdate` edits that message in place into a live scoreboard each round (no new messages); `_onMapComplete` posts a map-summary embed when the active map number advances (the final map is covered by `_onComplete` instead); `_onDelayed` is still **log-only** (see [roadmap](./roadmap.md)).
- **Ops visibility**: abnormal exits (`stale`, `max_poll_overrun`, failure cap, `cancelled`) post a plain-text note to the optional `OPS_WEBHOOK_URL` webhook via `_notifyOps`, falling back to `console.warn` when unset — tracker deaths are no longer silent.

## Discord embeds

All embeds use the VLR.gg author block (event logo + name), brand colour `0xfe5360`, and link back to the match page.

- **Match start** (`buildMatchStartEmbed`): footer "Match Started", fields for best-of, scheduled time (`<t:unix:F>`), a `Stream` link, patch, a `Map Veto` field (one line per pick/ban/remains action, when the parser found the veto note), and per-map rows showing map names. The `Map N: TBD` rows are suppressed when no map name is known and the veto is present (they carry no information the veto doesn't). Sent with `pingHere: true` so the channel `@here`s. The `Stream` field renders the first `twitch.tv` stream from `match.streams` as a markdown link, and is omitted when there is no Twitch stream.
- **Live scoreboard** (`buildLiveScoreboardEmbed`): replaces the match-start embed **in place** on every completed round (webhook message edit — a new message per round would spam the channel). Description is the series score using team tags (`**KRX 1 : 0 TS**`), fields are per-played-map scorelines with a 🔴 marker on the live map, footer `Live — Map N, Round M`.
- **Map complete** (`buildMapCompleteEmbed`): posted as a fresh message when a mid-series map finishes (detected by the active map number advancing). Description lines: map final score, series score, and the map's top performer by ACS (`Top: spidey — 25/10/2 (310 ACS)`). The final map posts no map-complete embed — the match-complete embed covers it. No ping.
- **Match complete** (`buildMatchCompleteEmbed`): footer "Match Complete" (or "Match Forfeited"), fields show team scores side-by-side and a per-map row with `13-2`-style scoreline. No ping.

`sendDiscordEmbed` POSTs the payload to a webhook with `?wait=true` and returns the created message id (`null` on failure); `editDiscordEmbed` PATCHes `<webhook>/messages/<id>` to update an embed in place; `sendOpsMessage` POSTs plain text (used by `_notifyOps`). All three log (do not throw) on non-2xx responses or network failures.

## Cloudflare bindings

Defined in `wrangler.jsonc`, typed in `worker-configuration.d.ts` (regenerate with `pnpm cf-typegen` after binding changes):

- `DISCORD_WEBHOOK_URL` — required secret (declared under `secrets.required`).
- `OPS_WEBHOOK_URL` — **optional** secret for abnormal-exit alerts (`_notifyOps` falls back to `console.warn` when unset). Wrangler's `secrets` config only supports `required`, so the optional typing lives in `src/env.d.ts` (merged into the generated `Env`).
- `MATCH_DISCOVERY` — Workflow binding for `MatchDiscoveryWorkflow` (workflow name `valor-match-discovery`). Carries the hourly `schedules: ["0 * * * *"]` cron; nothing calls the binding directly.
- `MATCH_TRACKER` — Workflow binding for `MatchTrackerWorkflow` (workflow name `valor-match-tracker`, `limits.steps: 25000`).

There is **no** `API_TOKEN`, `DB`, or `RATE_LIMITER` binding.

## Triggers

- Hourly cron `0 * * * *`, attached as `schedules` on the `MATCH_DISCOVERY` workflow binding (not a top-level `triggers.crons` + `scheduled` handler). No queues, no Durable Objects, no fetch handler.

## Internal dependencies

- `@vlr-gg/parser` — HTML parser for VLR.gg pages (`parseMatch`, `parseMatches`, `parseEvents`); returns `Result` types from `better-result`. Errors are surfaced by calling `.isErr()` and throwing `result.error` so the workflow's retry mechanism can catch them.
- `@vlr-gg/vlr-client` — typed HTTP client for VLR.gg endpoints (`/`, `/:id`, `/events`, `/matches`).

## VLR.gg quirks

The `data-utc-ts` attribute on match pages is **mislabeled** — it actually contains US Eastern time, not UTC. The parser handles this; don't "fix" it by treating it as UTC.

## Path aliases

- `~/*` → `./src/*` (tsconfig + vitest config — works).
- `@/*` → `./tests/*` in `vitest.config.ts` only — **broken** (the directory is `__tests__/`). Use relative imports from test files.
