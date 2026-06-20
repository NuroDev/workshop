# Roadmap

## Now

- Refining match start Discord embed details (recently shipped — keep an eye on the field layout for upcoming matches with TBD maps).

## Next

- Fix the broken `@/*` test alias in `vitest.config.ts` — point it at `__tests__/` or remove it entirely.
- Wire `_onRoundUpdate` and `_onDelayed` to Discord (currently log-only in `MatchTrackerWorkflow`; need dedicated embed builders).

## Later

- Optional non-VCT tiers (VCL / Game Changers) behind a per-tier webhook config.
- Surface more than one stream link, or non-Twitch streams (YouTube), in the match-start embed once we know which broadcasters matter most.
- Per-event opt-in/opt-out instead of relying solely on tier-based event allow-sets.
- Backoff / jitter on the poll interval when a match is stalled between maps.

## Open questions

- Should `MAX_CONSECUTIVE_FAILURES = 5` be lower for live matches so dead webhooks abort faster?
- Is the 6h `MAX_POLL_ITERATIONS` ceiling enough for long bo5s with extended pauses?
- Worth surfacing workflow exit reasons (`stale`, `max_poll_overrun`) anywhere besides logs?
- Should discovery recover a tracker that died/errored mid-match? `dispatchTrackers` currently skips any `match-<id>` whose instance already exists, so a crashed tracker is never re-seeded.
