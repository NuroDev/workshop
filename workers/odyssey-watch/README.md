# odyssey-watch

A Cloudflare Worker that watches **The Odyssey** at **BFI IMAX, Waterloo** and pings Discord when seats open up. The run is sold out through 10 September 2026, so the interesting event is a returned ticket, a released hold, or a new date going on sale.

Discovery runs **hourly** (`0 * * * *`) as a cron-scheduled Workflow. Notifications go to a Discord webhook and are prefixed with `@here`.

## How it finds seats

BFI IMAX sells through Tessitura's web front end (TNEW). Its listing page embeds the whole search result set as two inline arrays — a `searchNames` header row and a `searchResults` matrix — including a live seat count per screening (`availability_num`). The worker reads that feed instead of scraping the rendered table.

The listing widget paginates at 5 screenings per page (29 pages for this run), but both pagination values are honoured as query params, so one request with `page_size=200` returns all ~145 screenings:

```
https://whatson.bfi.org.uk/imax/Online/article/odyssey-the-film-imax-70mm-2026
  ?BOset::WScontent::SearchResultsInfo::current_page=1
  &BOset::WScontent::SearchResultsInfo::page_size=200
```

Only `default.asp` listing pages are read. Seat maps (`mapSelect.asp`, `seatSelect.asp`) are `Disallow`ed in BFI's `robots.txt` and are never requested.

> [!IMPORTANT]
> The BFI ticketing paths sit behind a **Cloudflare managed challenge**. A plain HTTP client (curl, and quite possibly a Worker `fetch`) gets a `Just a moment…` interstitial instead of the page. `fetchPerformances()` in [`src/lib/tnew.ts`](./src/lib/tnew.ts) detects this and fails the run with an explicit error, and is the single seam to swap for a real browser (Cloudflare Browser Rendering) if that happens. **Verify this on the first deploy** — see [Verify the upstream fetch](#5-verify-the-upstream-fetch).

## Setup

### 1. Create the Discord webhook

In Discord: **Server Settings → Integrations → Webhooks → New Webhook**, pick the channel, then **Copy Webhook URL**.

The URL embeds a token, so it is a secret:

```sh
pnpm wrangler secret put DISCORD_WEBHOOK_URL --cwd workers/odyssey-watch
```

For local dev, copy `.env.example` to `.env` and paste it there too.

### 2. Choose who gets pinged

`DISCORD_MENTION` in `wrangler.jsonc` `vars` is prefixed to the message content. It ships as `@here`; use `@everyone`, `<@USER_ID>`, or `<@&ROLE_ID>` instead if you prefer.

### 3. Create the KV namespace

```sh
pnpm wrangler kv namespace create SEAT_STATE --cwd workers/odyssey-watch
```

Paste the returned `id` over the placeholder in the `kv_namespaces` entry in `wrangler.jsonc`.

### 4. Deploy

```sh
pnpm deploy:odyssey-watch
```

The worker has no public surface — `workers_dev` is off and the `fetch` handler only 404s.

### 5. Verify the upstream fetch

Kick off a run by hand and watch the logs, to confirm the edge is not being challenged:

```sh
pnpm wrangler tail odyssey-watch
```

```sh
pnpm wrangler workflows trigger odyssey-watch-seat-watch
```

A healthy run logs `No new seats across 144 screenings` (or posts to Discord). If it fails with `blocked by a Cloudflare challenge`, plain `fetch` is not getting through and `fetchPerformances()` needs to go via Browser Rendering.

## Development

```sh
pnpm --filter @workers/odyssey-watch test        # vitest
pnpm --filter @workers/odyssey-watch typecheck   # tsc
pnpm --filter @workers/odyssey-watch dev         # wrangler dev
```

Trigger a run locally (with `wrangler dev` running):

```sh
wrangler workflows trigger odyssey-watch-seat-watch
```

## Retiring it

The run ends 10 September 2026. When you have your ticket (or the film leaves), delete the worker and its state:

```sh
pnpm wrangler delete --name odyssey-watch
```

## Plans

- [Architecture](./plans/architecture.md) — data source, availability rule, state, workflow steps, Discord, bindings.
- [Roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions.
- [Testing](./plans/testing.md) — Vitest + Miniflare, MSW, the listing fixture, KV isolation.
- [Decisions](./plans/decisions.md) — architectural decisions log.
