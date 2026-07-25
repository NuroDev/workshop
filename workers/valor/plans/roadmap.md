# Roadmap

## Now

- Watch the first live matches on the new 30s cadence: live-scoreboard edits (`_onRoundUpdate`), map-complete embeds, and veto fields all shipped 2026-07-19 and have only been validated against fixtures/tests, not a real live VCT match.

## Next

- Fix the broken `@/*` test alias in `vitest.config.ts` — point it at `__tests__/` or remove it entirely.
- Wire `_onDelayed` to Discord (still log-only; needs a small "match delayed" embed).
- Set `OPS_WEBHOOK_URL` in prod (`wrangler secret put`) so abnormal tracker exits alert instead of landing in `console.warn`.

## Later

- Optional non-VCT tiers (VCL / Game Changers) behind a per-tier webhook config. The region/international keyword classification in valo-tui (`Masters/Champions/EWC` international list with a "Challengers is regional" carve-out) is a useful reference for per-league routing on top of the tier allow-set.
- Special-case notifications by bracket phase (e.g. a louder ping for Grand Finals). `eventSeries` is already parsed; valo-tui's `sectionOf`/`roundRankOf` phase classification (upper/lower/final + round rank from strings like "Upper Semifinals") is the pattern to port.
- Surface more than one stream link, or non-Twitch streams (YouTube), in the match-start embed once we know which broadcasters matter most.
- Per-event opt-in/opt-out instead of relying solely on tier-based event allow-sets.
- Backoff / jitter on the poll interval when a match is stalled between maps.
- **List-page status oracle** if the tracker limit ever rises: one `/matches` poll covers every match's status transitions (valo-tui's model — request volume fixed regardless of match count), with detail fetches only at transition time and while live. Not worth the rebuild at `limit: 3`.
- **Parser-generation stamping** if this worker ever caches parsed data (KV/D1): stamp cached blobs with a parser version and invalidate on mismatch (valo-tui's `CacheVersion` pattern), instead of letting stale shapes linger.

## Open questions

- Should `MAX_CONSECUTIVE_FAILURES = 5` be lower for live matches so dead webhooks abort faster?
- Is the 6h `MAX_POLL_ITERATIONS` ceiling enough for long bo5s with extended pauses?
- Re-seeding only covers **dead** (errored/terminated) trackers. A tracker that _finished_ with `stale`/`max_poll_overrun` output leaves a `complete` instance, so its match is never re-tracked — same for a postponed match whose tracker exited before the reschedule. Worth inspecting the finished instance's output status in `resolveTrackerId`?
- Discord rate limits on the per-round scoreboard edit (one PATCH per completed round, ~every 1–2 min per live match) look comfortably inside webhook limits — verify during the first live bo5.
