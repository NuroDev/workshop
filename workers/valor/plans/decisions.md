# Decisions

## 2026-06-20 — `dispatchTrackers` skips already-tracked matches

**Context**: `selectTrackableMatches` keeps `status === 'live'` as well as `'upcoming'` (so a match first observed while already live still gets a tracker — `MatchTrackerWorkflow.run` handles a `live` seed). But a `MatchTrackerWorkflow` runs up to 6h, so a match still live across an hourly discovery boundary is re-selected with the same `match-<id>`. `createBatch` throws on a duplicate id and, being a batch, takes the whole call down — so genuinely new matches in the same run also fail to dispatch. Because `dispatch-trackers` is a retrying workflow step, that burned the retries and errored the discovery run every hour while any tracked match was live.
**Decision**: `dispatchTrackers` filters out targets that already have a running instance (via `env.MATCH_TRACKER.get(id)`, which rejects when unknown) before calling `createBatch`. Seed-on-live is preserved for genuinely new live matches; already-tracked matches are skipped rather than re-dispatched.
**Consequences**: Discovery no longer errors on the expected "already tracked" condition. A tracker that died/errored is **not** auto-recovered (its instance id still exists, so it's skipped) — left as an open question in `plans/roadmap.md` if recovery is wanted later.

## 2026-06-18 — Discovery runs as a cron-triggered Workflow

**Context**: Hourly discovery ran in a plain `scheduled` handler (`ScheduleController.task` from `@workers/utils`). A `scheduled` handler does **not** retry, so a VLR.gg outage at the top of the hour silently dropped that hour's discovery — a match starting before the next tick could miss its `onStart` ping. Cloudflare shipped cron Workflows on 2026-06-02 (`schedules` on a Workflow binding).
**Decision**: Replaced the `scheduled` handler with a `MatchDiscoveryWorkflow` (`src/workflows/match-discovery.ts`) triggered by `schedules: ["0 * * * *"]` on a new `MATCH_DISCOVERY` binding. Discovery is split into three independently-retrying steps (`fetch-event-names` → `select-matches` → `dispatch-trackers`); `src/utils/matches.ts` exposes those as `fetchTierEventNames` / `selectTrackableMatches` / `dispatchTrackers`, with `scheduleMatches()` kept as a thin composition. Dropped `triggers.crons`, `src/scheduled.ts`, and the `@workers/utils` dependency. `MatchTrackerWorkflow` is unchanged — it must stay binding-dispatched because each instance needs a `matchId` param, which `schedules` cannot pass.
**Consequences**: Discovery gets retries + durable execution for free. `step.do()` returns are JSON-serialized, so the event-name allow-set crosses the step boundary as a `string[]` (not a `Set`), and `dispatchTrackers` no-ops on an empty set (an empty `createBatch` hangs under Miniflare and is pointless in prod). The worker now has no handlers; an empty `export default {}` is required so wrangler builds in module (not service-worker) format. Needs a current Wrangler that recognizes `schedules` (validated on 4.100.0).

## 2026-06-10 — Match-start embed shows a single Twitch stream link

**Context**: The match-start embed didn't link to any stream. VLR.gg match pages list multiple streams (official, per-region, co-streams) and collapse extras behind a JS-hydrated "MORE STREAMS (N)" button that the parser cannot see.
**Decision**: `buildMatchStartEmbed` adds one non-inline `Stream` field rendering the first `twitch.tv` stream from `match.streams` as a markdown link. Twitch-only for now; non-Twitch (YouTube, etc.) streams are skipped, and the field is omitted entirely when no Twitch stream is present. The "most relevant" link is whichever Twitch stream VLR renders first in `.match-streams-container` — no relevance ranking or browser-based expansion of the collapsed list.
**Consequences**: Simple and faithful to the server-rendered page. If a match's only Twitch stream is hidden behind "MORE STREAMS", we show nothing; revisit with a headless browser only if that proves common.

## 2026-05-01 — Internal library deps moved to `@vlr-gg/*` scope

**Context**: Imports from `@valor/parser` and `@valor/vlr-client` overloaded the name `valor`, which is also this worker and the Cloudflare Worker name.
**Decision**: The library scope was renamed workshop-wide from `@valor` to `@vlr-gg`. This worker's `package.json` deps and source/test imports updated accordingly. The worker name (`valor`) and package name (`@workers/valor`) are unchanged.
**Consequences**: All future imports use `@vlr-gg/parser` / `@vlr-gg/vlr-client`. See root `plans/decisions.md` for the workshop-wide rationale.

## 2026-05-01 — Adopted plans/ structure

**Context**: Per the workshop-wide convention adopted on 2026-05-01.
**Decision**: This worker uses the standard worker plans set (architecture / roadmap / testing / decisions).
**Consequences**: CLAUDE.md is now an index; detail lives here.

## No HTTP surface

**Context**: The worker exists only to drive a cron-triggered tracking pipeline.
**Decision**: `src/index.ts` exports the two workflow classes plus an empty default handler — no `fetch` handler, no Hono router, no database binding.
**Consequences**: Local discovery runs through `wrangler workflows trigger valor-match-discovery`. There is nothing to test via `testClient` — drive the workflows directly with `introspectWorkflowInstance`.

## 2026-06-18 — Inlined the match tracker workflow (removed `defineMatchTracker`)

**Context**: `MatchTrackerWorkflow` was produced by a `defineMatchTracker(options)` factory in `src/utils/match-tracker.ts`, with Discord behaviour injected as `onStart`/`onComplete`/`onDelayed`/`onRoundUpdate` hook options from `src/index.ts`. Only one caller ever existed, and only `onStart`/`onComplete` were ever wired — the options/hook indirection bought nothing.
**Decision**: Deleted the factory and inlined `MatchTrackerWorkflow` as a plain `WorkflowEntrypoint` in `src/workflows/match-tracker.ts` (alongside `match-discovery.ts`; both workflows now live under `src/workflows/`). Tuning is hardcoded in module constants; `run()` delegates to private methods (`_pollLoop`, `_handleUpcoming`, `_fetchMatchData(Soft)`, and `_on*` transition handlers). `_onStart`/`_onComplete` post Discord embeds inline; `_onDelayed`/`_onRoundUpdate` keep their detection but are **log-only** for now. Step IDs are preserved exactly, so replay semantics are unchanged. The unused `'skipped'` result variant was dropped.
**Consequences**: One fewer indirection layer and no dead configurability. Wiring the log-only hooks to Discord later is a localized change inside the class. If a second consumer ever needs this, re-extract then — not before.

## VCT-only tier filter via event allow-set

**Context**: The VLR.gg `/matches` feed mixes VCT, Challengers, Game Changers, T3, and showmatches.
**Decision**: Fetch `/events?tier=vct` first, build an allow-set of ongoing/upcoming event titles, and filter `/matches` against it. No event-name regexes.
**Consequences**: One extra HTTP round-trip per cron run, but no maintenance burden chasing event-name format changes. Pass `{ tier: null }` to opt out.

## Workflow step limit at 25000

**Context**: Default poll = 15s, max lifetime = 6h → up to ~1440 iterations × ~2 steps = ~2880 steps.
**Decision**: `wrangler.jsonc` sets `workflows[].limits.steps: 25000` for ample headroom.
**Consequences**: Plenty of room for retry-induced step expansion; no need to revisit unless the polling loop changes shape.

## Soft fetch + consecutive-failure cap

**Context**: VLR.gg occasionally 5xxs or rate-limits.
**Decision**: In-loop fetches use `_fetchMatchDataSoft` which swallows errors; after `MAX_CONSECUTIVE_FAILURES = 5` null fetches, the workflow exits with `status: 'max_poll_overrun'`.
**Consequences**: Transient blips don't kill workflows, but persistent outages don't burn the full 6h budget either.
