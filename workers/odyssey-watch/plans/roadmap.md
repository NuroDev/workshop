# Roadmap

## Now

- **Verify plain `fetch` gets through from the edge.** The upstream sits behind a Cloudflare managed challenge and this could not be tested locally. On first deploy, run `wrangler workflows trigger odyssey-watch-seat-watch` with `wrangler tail` attached and confirm the run reports a screening count rather than `blocked by a Cloudflare challenge`.
- **Fill in the placeholders.** `SEAT_STATE`'s namespace id in `wrangler.jsonc`, and the `DISCORD_WEBHOOK_URL` secret.

## Next

- **Browser Rendering fallback**, if and only if the check above fails: fetch the listing through Cloudflare Browser Rendering inside `fetchPerformances()` and hand the HTML to `parseListing()` unchanged. Needs a paid Workers plan; adds browser time per run.
- **Drop the polling interval** if hourly proves too slow to catch returns. One request per run makes 15-minute polling cheap; the cron is a one-line change.

## Later

- **Watch a second film or venue.** The permalink and TNEW base are constants in `src/lib/tnew.ts`; generalising means a list of `{ permalink, stateKey }` and one KV key per watch. Not worth doing speculatively.
- **Report seat _increases_, not just zero-to-some.** Currently a screening that goes from 2 seats to 40 is silent, because it was already available. Fine for "get me a ticket", wrong for "get me four seats together".

## Open questions

- **Is a Worker `fetch` challenged the same way curl is?** Unknown until deployed — the whole of _Now_ hangs off this.
- **What does `availability_status: "U"` with `availability_num: -1` actually mean?** One 26 July screening reports it and the site renders `Error`. Treated as unavailable, which is right either way, but it may indicate a performance in an odd sales state that could flip to bookable without the count going positive first.
- **Does the run extend past 10 September 2026?** The listing page advertises "more September screenings on sale soon". New dates are picked up automatically, but the worker should be retired once a ticket is in hand — see the README.
