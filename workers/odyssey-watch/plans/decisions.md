# Decisions

## 2026-07-25 — Read TNEW's inline `searchResults` feed rather than scraping or a browser

**Context** BFI IMAX sells through Tessitura (TNEW). The Odyssey's listing page renders its screening table client-side and paginates at 5 rows across 29 pages, with each row showing only `Sold out!` / `On sale` / `Error`. The obvious routes were scraping the rendered table (needs a browser, or session-bound `sToken` pagination) or driving 29 requests.

**Decision** Read the `articleContext` object embedded in the page's inline `<script>`: a `searchNames` header row plus a `searchResults` matrix, which carries `availability_num` — the live seat count — for every screening. `BOset::WScontent::SearchResultsInfo::page_size=200` is honoured as a query param, so one request returns all ~145 screenings without a session token.

**Consequences** One HTTP request per run, an exact seat count rather than a three-state label, and no headless browser. The feed is undocumented and could disappear in a TNEW upgrade, so `parseListing()` fails loudly (with a distinct message per failure mode) instead of degrading. Rows are keyed by `searchNames` rather than by column index, so column churn upstream surfaces as a validation error rather than a wrong number.

## 2026-07-25 — Kept plain `fetch` behind a swap seam despite the Cloudflare challenge

**Context** `/imax/Online/*` sits behind a Cloudflare managed challenge: curl gets `403` / `Just a moment…`, while a real browser passes. Whether a Worker `fetch` from Cloudflare's own edge is challenged could not be tested locally (`wrangler` was not authenticated), and spoofing a Chrome `User-Agent` was rejected as evasion rather than a fix.

**Decision** Ship plain `fetch` with an honest descriptive `User-Agent`, isolated in `fetchPerformances()`, and detect the interstitial explicitly so a challenged run fails with `blocked by a Cloudflare challenge` rather than a vague parse error. If the edge is challenged, swap that one function to fetch via **Cloudflare Browser Rendering** — a real Chromium that runs the challenge script legitimately — and hand the HTML to `parseListing()` unchanged.

**Consequences** The cheap path ships first and is verified with one manual `wrangler workflows trigger` on deploy (documented in the README). The heavy path stays behind a single-function boundary, and `parseListing()` is already written to take HTML from anywhere, so the swap touches no other file and no test. Browser Rendering would add a paid-plan dependency and per-run browser time, which is why it is not the default.

## 2026-07-25 — Availability state is an overwritten snapshot, not a growing "seen" set

**Context** careers-watch stores `seen-job-ids` as a union that only grows, because a job posting is announced once and never again. Seats behave differently: a screening can sell out and reopen repeatedly as tickets are returned or holds are released.

**Decision** Store a single key, `available-performance-ids`, and **overwrite** it each run with the ids that are available right now. Announce any performance that is available and absent from the previous snapshot.

**Consequences** A screening that reopens is announced again, which is the point of the watcher. A brand-new on-sale date needs no separate code path — its id is simply absent from the snapshot. The cost is that state carries no history, so "when did this last have seats?" is not answerable from KV; the Discord channel is the log.

## 2026-07-25 — Notify before persisting, and fail the step if Discord rejects

**Context** careers-watch logs Discord failures rather than throwing, because it posts one message per role and a retry would re-post the others. This worker posts a single message per run, and missing an alert defeats its purpose.

**Decision** `postAvailabilityMessage` returns a `Result`; the `notify` step throws on `Err`, and `save-available` runs only after it succeeds.

**Consequences** If Discord is unreachable the workflow errors with state untouched, so the next hourly run re-detects the same seats and tries again. The tradeoff is a possible duplicate ping if a request succeeds but its response is lost — acceptable, since a duplicate is far better than a miss.

## 2026-07-25 — Webhook delivery, no bot and no public route

**Context** careers-watch needs a Discord application: its `Ignore` button posts interactions back to a `/interactions` endpoint, which forces a bot token, an Ed25519 signature check, and a `workers.dev` route. This watcher only needs to say "seats are available, go book".

**Decision** Deliver through an incoming webhook (`DISCORD_WEBHOOK_URL`), with `@here` supplied by the `DISCORD_MENTION` var. Set `workers_dev: false` and have the `fetch` handler return 404 for everything.

**Consequences** One secret, no Discord application, no signature verification, no reachable surface to secure. Buttons and message editing are off the table; adding either later would mean introducing an application and an interactions endpoint, at which point careers-watch is the template.
