# Decisions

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
**Decision**: `src/index.ts` exports only `scheduled` — no `fetch` handler, no Hono router, no database binding.
**Consequences**: Local invocation goes through `wrangler dev --test-scheduled` and `/cdn-cgi/handler/scheduled?cron=0+*+*+*+*`. There is nothing to test via `testClient` — invoke `scheduled.scheduled` directly.

## Local workflow factory (not a shared package)

**Context**: `MatchTrackerWorkflow` is the only workflow in the monorepo.
**Decision**: `defineMatchTracker(options)` lives in `src/utils/match-tracker.ts` and is composed in `src/index.ts`. It is not extracted to `@vlr-gg/*`.
**Consequences**: Discord-specific hooks live in this worker. If a second consumer ever appears, extract the factory; until then, keep it co-located.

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
