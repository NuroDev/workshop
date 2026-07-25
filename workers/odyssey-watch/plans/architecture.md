# Architecture

**odyssey-watch** watches every screening of **The Odyssey** at **BFI IMAX, Waterloo** and pings a Discord webhook when one has seats that it did not have on the previous run.

## One surface

| Surface                                             | Trigger                                                     | Responsibility                                                    |
| --------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------- |
| `SeatWatchWorkflow` (`src/workflows/seat-watch.ts`) | Cron `schedules: ["0 * * * *"]` on the `SEAT_WATCH` binding | Read the run's live seat counts, announce anything newly bookable |

`src/index.ts` exports the workflow class (for the binding) plus a `fetch` handler that only ever 404s. `workers_dev` is off: unlike cf-careers-announcer there are no Discord interactions to receive, so the worker has no public surface. The handler exists solely because a Worker needs one.

## Data source

BFI IMAX sells through **Tessitura's web sales front end (TNEW)** at `whatson.bfi.org.uk/imax/Online/`. Three things about it shape this worker:

1. **The feed is inline, not in the markup.** Each listing page carries an `articleContext` object in an inline `<script>` with two parallel arrays — `searchNames` (a ~98-column header row) and `searchResults` (one row per performance). Among the columns are `availability_status` (a letter code) and **`availability_num`, the live seat count**. Reading this beats scraping the rendered `.result-box-item` table, which is assembled client-side.
2. **Pagination is a query param.** The widget serves 5 performances per page — 29 pages for this run — but `BOset::WScontent::SearchResultsInfo::page_size` is honoured per request, so `page_size=200` with `current_page=1` returns all ~145 performances in **one** request.
3. **Only `default.asp` is read.** BFI's `robots.txt` disallows the seat-map pages (`mapSelect.asp`, `seatSelect.asp`, `showSeats.asp`) and `/WebAPI/`. The listing article page is not disallowed, and it is the only thing fetched.

```
GET https://whatson.bfi.org.uk/imax/Online/article/odyssey-the-film-imax-70mm-2026
      ?BOset::WScontent::SearchResultsInfo::current_page=1
      &BOset::WScontent::SearchResultsInfo::page_size=200
```

### Parsing (`src/lib/tnew.ts`)

- `extractArrayLiteral(html, key)` finds `<key> : [ … ]` and returns its source, scanning with a **bracket-depth counter that skips string literals** — values such as `keywords` contain `[` and `]`, so a regex would mis-terminate.
- `parseArrayLiteral` strips a trailing comma before the literal's **own final** `]` (it is generated JavaScript, not strict JSON) and `JSON.parse`s it. Deliberately not a blanket `/,(\s*])/g`: that reaches inside string values, and the result would still be valid JSON — a silently wrong cell rather than a loud failure.
- `parseListing(html)` zips `searchNames` against each row into a record, then validates with `RawPerformanceSchema` (zod, single source of truth; `Performance` derived via `z.infer`). **Fields are looked up by name**, so an upstream column being added or reordered cannot silently shift the seat count onto the wrong field.
- `fetchPerformances()` is the **swap seam**: it does the HTTP and hands the body to `parseListing`. See [The Cloudflare challenge](#the-cloudflare-challenge).

The schema's `.transform()` projects the six columns used into camelCase, resolving `additional_info` (a relative `default.asp?…context_id=…` link into the buy flow) against the TNEW base to give an absolute `bookingUrl`.

Times are kept as TNEW's own display string (`"Saturday 25 July 2026 15:15"`) rather than parsed into a `Date`. It is already how the site renders them, and it avoids hardcoding a Europe/London offset to build a Discord `<t:…>` timestamp.

## The Cloudflare challenge

The `/imax/Online/*` paths sit behind a **Cloudflare managed challenge**. A client that cannot execute the challenge script receives a `Just a moment…` interstitial (curl gets a `403`) instead of the listing.

`fetchPerformances()` therefore passes `acceptStatus: () => true` and reads the body itself. This is load-bearing: `safeFetch`'s default only accepts 2xx, so a challenge would resolve to `Err(HttpError)` **before the body was read**, `isChallengePage()` would never run, and the operator would see a generic `HTTP 403` instead of the message the README tells them to look for. Order matters too — the challenge check runs _before_ the status check, since a challenge is itself a non-2xx response.

`isChallengePage()` detects it (`/cdn-cgi/challenge-platform/`, `Just a moment...`) so the run fails with an actionable error instead of a confusing "no feed found". `CHALLENGE_MESSAGE` is shared between that path and `parseListing()`, so every route to a challenge produces the same string. If a plain Worker `fetch` from Cloudflare's edge turns out to be challenged too, the fix is confined to `fetchPerformances()`: fetch the page through **Cloudflare Browser Rendering** (a real Chromium, which runs the challenge as any browser does) and pass the resulting HTML to `parseListing()` unchanged. Nothing else in the worker knows how the HTML arrived.

## Availability rule (`src/lib/availability.ts`)

- `isAvailable(performance)` → `availableSeats > 0`. That is the whole rule: sold out reads `0`, and a performance whose availability could not be resolved reads `-1`.
- `availability_status` is a letter code — `G` good, `L` limited, `S` sold out, `U` unknown — that only ever restates the count, so it is carried into the notification for context rather than used as the test.
- `selectNewlyAvailable(performances, previouslyAvailable)` keeps the available performances whose ids were **not** available on the previous run.

## State (`SEAT_STATE` KV)

A single key, `available-performance-ids` (`src/lib/state.ts`), holding a JSON array of the performance ids that had seats on the previous run.

It is a **snapshot, overwritten every run** — deliberately unlike cf-careers-announcer's monotonic `seen-job-ids` union. A performance that sells out drops out of the snapshot, so if seats reappear later it is announced again, which is exactly the event worth knowing about. A missing or malformed value reads as an empty set, so a first run is never an error.

A brand-new date going on sale needs no special handling: its id is absent from the snapshot, so the same rule announces it.

## Workflow steps (`SeatWatchWorkflow.run`)

1. `fetch-performances` — fetch + parse the listing; throws on failure so the step retries.
2. `select-newly-available` — load the snapshot, keep performances that are bookable now and were not before.
3. `notify` — post one Discord message covering them (skipped when there are none). Throws if Discord rejects it.
4. `save-available` — overwrite the snapshot with every currently-available id.

**Ordering matters**: notify runs _before_ persisting. If Discord never accepts the message the workflow errors with state untouched, so the next hourly run re-detects the same seats and tries again. A duplicate ping is a far better failure mode than a silently dropped one.

Step returns cross a JSON boundary, so only plain values are passed.

## Discord (`src/lib/discord.ts`)

`postAvailabilityMessage(env, performances)` POSTs to `DISCORD_WEBHOOK_URL`. A webhook rather than a bot: there are no interactive components to serve, so this needs no Discord application, no bot token, and no public endpoint.

- **Content** — `${DISCORD_MENTION} Tickets just opened up for N screenings of The Odyssey at BFI IMAX`.
- **`allowed_mentions`** — set explicitly to `{ parse: ['everyone', 'roles', 'users'] }` rather than relying on Discord's default, because a silently unparsed mention would defeat the point of the watcher. The content is entirely worker-authored, so nothing user-supplied can smuggle in an unintended ping.
- **Embed** — BFI purple, titled `🎟️ The Odyssey — seats available`, linking to the listing page, with one description line per screening: `**<when>** — N seats · [Book](<url>)`. Capped at 20 lines (Discord's description limit is 4096 characters and the run has ~145 screenings), with an `…and N more screening(s)` tail.

It returns a `Result` instead of logging and continuing, so the workflow can fail the step — see the ordering note above.

## Bindings

- `DISCORD_WEBHOOK_URL` — required secret; the webhook URL embeds its token.
- `DISCORD_MENTION` — non-secret `var`, prefixed to the message content (`@here` by default).
- `SEAT_STATE` — KV namespace for the availability snapshot.
- `SEAT_WATCH` — Workflow binding for `SeatWatchWorkflow`; carries the hourly cron.
