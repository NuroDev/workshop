# CLAUDE.md

**odyssey-watch** is a Cloudflare Worker that watches **The Odyssey** at **BFI IMAX, Waterloo** and pings a Discord webhook (`@here`) when seats open up on a screening that had none on the previous run. The run is sold out through 10 September 2026, so the event of interest is a returned ticket, a released hold, or a new date going on sale.

## Critical rules

- **One surface**: a cron `SeatWatchWorkflow` (hourly `0 * * * *` via `schedules` on the `SEAT_WATCH` binding). The `fetch` handler in `src/index.ts` only 404s and `workers_dev` is off — there is deliberately no public route. Keep both exports.
- **Data comes from the inline TNEW feed, not the rendered table.** The listing page embeds `searchNames` (header row) + `searchResults` (matrix) as inline JS, including `availability_num` — the live seat count. Do not DOM-scrape the `.result-box-item` markup.
- **Fields are read by name, never by column index.** TNEW ships ~98 columns; `src/lib/tnew.ts` zips `searchNames` against each row before validating, so an upstream column being added or reordered cannot silently shift the seat count.
- **One request per run.** The widget paginates at 5, but `BOset::WScontent::SearchResultsInfo::page_size=200` (with `current_page=1`) is honoured as a query param and returns the whole run. Do not walk 29 pages.
- **Only `default.asp` listing pages are fetched.** BFI's `robots.txt` disallows the seat maps (`mapSelect.asp`, `seatSelect.asp`); never request them.
- **The upstream sits behind a Cloudflare managed challenge.** `fetchPerformances()` passes `acceptStatus: () => true` **on purpose** — the challenge is served with a 403, and `safeFetch`'s default 2xx-only check would discard the body before `isChallengePage()` could see it. Do not "tidy" that back to the default, and keep the challenge check ahead of the status check. It is the **single seam** to swap for Cloudflare Browser Rendering if plain `fetch` stops getting through — `parseListing()` takes HTML and does not care where it came from.
- **Availability is `availability_num > 0`.** The letter in `availability_status` (`G` good, `L` limited, `S` sold out, `U` unknown) only restates the count; it rides along in the notification for context and is not the test.
- **State is a snapshot, not a history.** The single KV key `available-performance-ids` is _overwritten_ each run with what is available now, so a screening that sells out and reopens is announced again. Do not turn it into a union like cf-careers-announcer's `seen-job-ids`.
- **Notify before persisting.** If Discord never accepts the message the workflow errors with state untouched, so the next run re-detects. A duplicate ping beats a missed one — do not swallow Discord failures.
- **`step.do()` returns are JSON-serialized** — pass plain arrays/objects across step boundaries, never a `Set`.
- **`SEAT_STATE`'s id is a placeholder** in `wrangler.jsonc`; the webhook is a required secret. Fill both in before deploying (see README).
- **Use relative imports in tests**; only `~` → `src` is aliased for vitest. Run `check` / `format` / `lint` from the monorepo **root**.

## Commands

| Command           | Description                                      |
| ----------------- | ------------------------------------------------ |
| `pnpm cf-typegen` | Regenerate `worker-configuration.d.ts`           |
| `pnpm deploy`     | Deploy to Cloudflare                             |
| `pnpm dev`        | Local dev with `wrangler dev`                    |
| `pnpm test`       | Run vitest once                                  |
| `pnpm typecheck`  | Type-check via `tsc` (tsconfig + tests tsconfig) |

Trigger a run (with `wrangler dev` running, or against the deployment):

```sh
wrangler workflows trigger odyssey-watch-seat-watch
```

## Plans

- [Architecture](./plans/architecture.md) — data source, availability rule, state, workflow steps, Discord, bindings.
- [Roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions.
- [Testing](./plans/testing.md) — Vitest + Miniflare, MSW, the listing fixture, KV isolation.
- [Decisions](./plans/decisions.md) — architectural decisions log.

For workshop-wide conventions, see [../../plans/style-guide.md](../../plans/style-guide.md) and [../../plans/toolchain.md](../../plans/toolchain.md).
