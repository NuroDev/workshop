# Architecture

`brandbear` is a Cloudflare Worker exposing a JSON API that, given a domain,
returns a structured brand profile: name, description, logo(s), colour
palette, fonts, social links, and metadata. Lookups hit a hot KV cache,
fall through to a D1 index, and on miss trigger a multi-step extraction
pipeline backed by `fetch` + Browser Rendering + Workers AI.

Custom domain (planned): `brandbear.org`.

This document describes the **target** architecture for the v1 MVP. It is
intentionally larger than what we'll ship in week one — the roadmap
(`./roadmap.md`) sequences the build.

## Stack

- **Runtime**: Cloudflare Workers (single Worker; no Pages, no Containers
  for v1).
- **HTTP framework**: Hono + `@hono/zod-openapi` for typed endpoints,
  exposed via a `WorkerEntrypoint` class so other workshop workers can
  consume it via service bindings.
- **Database**: Cloudflare D1 via Drizzle ORM — brand index, extraction
  job log, domain aliases.
- **Object storage**: Cloudflare R2 — normalised logo / icon / screenshot
  assets, served via a signed-URL or short-lived public route.
- **Cache**: Cloudflare KV (hot path) + D1 (durable index) + R2 (assets).
- **Headless browser**: Cloudflare Browser Rendering (`@cloudflare/puppeteer`)
  for SPA / JS-heavy pages. Static HTML fetch first; render only on need.
- **Workflows**: Cloudflare Workflows for the multi-step extraction pipeline
  (durable, restartable, observable).
- **AI**: Workers AI via AI Gateway — palette refinement on screenshots,
  description summarisation, name canonicalisation. Optional / gated.
- **HTML parsing**: `htmlrewriter` (built-in `HTMLRewriter`) for streaming
  HEAD parsing — no DOM library in the hot path.
- **Validation**: `zod` for request/response and extraction-output schemas.
- **Errors**: `better-result` `Result` propagation through extractors.
- **Logging**: LogTape (per workshop convention).

## Entry points

| File                                      | Role                                                                |
| ----------------------------------------- | ------------------------------------------------------------------- |
| `src/worker.ts`                           | Worker entry — `fetch` (Hono), `queue`, `scheduled` (refresh sweep) |
| `src/api.ts`                              | `ApiWorker` `WorkerEntrypoint` mounting the OpenAPI Hono app        |
| `src/workflows/extract-brand.workflow.ts` | `ExtractBrandWorkflow` — full extraction pipeline                   |
| `src/scheduled.ts`                        | Cron sweep: refresh stale brands, garbage-collect failed jobs       |

## Cloudflare bindings (target)

Declared in `wrangler.jsonc`:

| Binding             | Type             | Purpose                                                               |
| ------------------- | ---------------- | --------------------------------------------------------------------- |
| `DB`                | D1               | `brandbear-data` — brand index, aliases, extraction log, API keys     |
| `ASSETS_BUCKET`     | R2               | `brandbear-assets` — logos, icons, screenshots                        |
| `CACHE`             | KV               | hot-path brand cache (`brand:<domain>`) + per-origin rate-limit state |
| `BROWSER`           | browser          | Cloudflare Browser Rendering binding                                  |
| `AI`                | ai               | Workers AI binding (routed through AI Gateway)                        |
| `EXTRACT_WORKFLOW`  | Workflow         | `brandbear-extract` (`ExtractBrandWorkflow`)                          |
| `REFRESH_QUEUE`     | queue (producer) | async refresh on cache miss when sync-extract would be too slow       |
| `REFRESH_QUEUE_DLQ` | queue (consumer) | same worker consumes its own refresh queue                            |
| `RL_PUBLIC`         | ratelimit        | per-API-key request rate limit                                        |
| `RL_ORIGIN`         | ratelimit        | per-origin scrape rate limit (politeness)                             |
| `METADATA`          | version_metadata | Worker version info                                                   |

No Durable Objects in v1 — KV + Workflow state is enough. Reconsider if
we need per-domain serialised refresh.

## Source layout (target)

```
src/
├── api.ts                    # ApiWorker entrypoint + Hono OpenAPI app
├── db/                       # Drizzle client + schema + migrations
│   ├── index.ts
│   ├── schema/
│   │   ├── brands.ts
│   │   ├── socials.ts
│   │   ├── domain-aliases.ts
│   │   ├── extractions.ts
│   │   └── api-keys.ts
│   └── migrations/
├── extract/                  # Pure extractors — input HTML/binary, output Result<Partial<Brand>>
│   ├── canonical-domain.ts   # normalise domain (lowercase, strip www, IDN)
│   ├── html-meta.ts          # <title>, meta description, OG, Twitter cards
│   ├── manifest.ts           # /manifest.webmanifest icons + theme_color
│   ├── icons.ts              # <link rel="icon" | "apple-touch-icon" | "mask-icon">
│   ├── theme-color.ts        # <meta name="theme-color">
│   ├── socials.ts            # anchor + JSON-LD sameAs scan
│   ├── jsonld.ts             # schema.org Organization extraction
│   ├── palette.ts            # k-means on logo / screenshot
│   ├── fonts.ts              # @font-face + <link href> heuristics
│   └── logo-pick.ts          # score candidates (svg > png > favicon), normalise
├── fetchers/                 # Side-effectful network operations
│   ├── http.ts               # polite fetch wrapper: UA, robots, per-origin RL
│   ├── robots.ts             # robots.txt parse + cache (KV)
│   └── browser.ts            # Browser Rendering session + screenshot
├── lib/
│   ├── auth.ts               # API key validation
│   ├── cache.ts              # KV get/set with stale-while-revalidate semantics
│   ├── domain.ts             # tldts-based parsing, alias canonicalisation
│   ├── id.ts                 # id prefixes (brand_, ext_, key_)
│   └── storage.ts            # R2 put + content-hash addressing
├── routes/                   # Hono route modules grouped by resource
│   ├── brands.ts             # GET /v1/brands/:domain, POST .../refresh
│   ├── logo.ts               # GET /v1/brands/:domain/logo[.svg|.png]
│   ├── search.ts             # GET /v1/search?q=
│   └── health.ts             # GET /healthz, /version
├── scheduled.ts              # ScheduleController — stale refresh, job GC
├── worker.ts                 # Worker entry
└── workflows/
    └── extract-brand.workflow.ts
```

## API surface (v1)

All routes under `/v1/`. JSON in, JSON out. OpenAPI doc at `/v1/openapi.json`.

| Method | Path                            | Purpose                                                   |
| ------ | ------------------------------- | --------------------------------------------------------- |
| GET    | `/v1/brands/:domain`            | Fetch brand. Cache-first, async refresh if stale.         |
| POST   | `/v1/brands/:domain/refresh`    | Force re-extract. Rate-limited per key.                   |
| GET    | `/v1/brands/:domain/logo`       | 302 to best logo asset (`?type=icon\|logo\|mark\|symbol`) |
| GET    | `/v1/brands/:domain/screenshot` | 302 to most recent homepage screenshot                    |
| GET    | `/v1/search?q=`                 | Search the index by name. Post-MVP; tiny TF-IDF over D1.  |
| GET    | `/healthz`                      | Liveness                                                  |
| GET    | `/version`                      | Build / version metadata                                  |

### Response shape (sketch)

```ts
type BrandResponse = {
	domain: string; // canonical
	name: string | null;
	description: string | null;
	logos: Array<{
		kind: 'logo' | 'icon' | 'mark' | 'symbol';
		format: 'svg' | 'png' | 'jpg' | 'ico' | 'webp';
		url: string; // brandbear-hosted R2 url
		sourceUrl: string; // original
		width: number | null;
		height: number | null;
		theme: 'light' | 'dark' | null;
	}>;
	colors: {
		primary: string | null; // hex
		palette: Array<{ hex: string; population: number }>;
		themeColor: string | null; // <meta name="theme-color">
	};
	fonts: Array<{ family: string; source: 'google' | 'self-hosted' | 'unknown' }>;
	socials: Array<{
		kind:
			| 'twitter'
			| 'github'
			| 'linkedin'
			| 'youtube'
			| 'instagram'
			| 'facebook'
			| 'tiktok'
			| 'mastodon'
			| 'bluesky'
			| 'discord'
			| 'other';
		url: string;
		handle: string | null;
	}>;
	extractedAt: string; // ISO
	quality: 'high' | 'medium' | 'low'; // confidence heuristic
	source: 'cache' | 'fresh';
};
```

## Database schema (D1)

Drizzle in `src/db/schema/`:

- **`brands`** — `domain` (pk, canonical), `name`, `description`,
  `primary_color`, `palette_json`, `theme_color`, `quality`,
  `first_seen_at`, `last_refreshed_at`, `extraction_version`.
  Asset URLs are computed from R2 keys, not stored.
- **`brand_assets`** — `(brand_domain, kind, format)` → R2 key, dimensions,
  source url, theme flag. Multiple rows per brand.
- **`socials`** — `(brand_domain, kind)` → url, handle.
- **`domain_aliases`** — `alias_domain` (pk) → `canonical_domain`. Drives
  `www.x.com → x.com`, brand-renamed domains, etc.
- **`extractions`** — job log: `id`, `domain`, `status`
  (`queued|running|ok|partial|failed`), `source` (`static|render|cached`),
  `started_at`, `finished_at`, `error_code`, `error_message`,
  `workflow_instance_id`.
- **`api_keys`** — `id`, `hashed_key`, `name`, `owner_email`, `tier`
  (`free|pro|enterprise`), `created_at`, `revoked_at`.

Migrations generated by `drizzle-kit` into `src/db/migrations/`.

## Caching strategy

Three tiers, each addressed by canonical domain.

1. **KV (`CACHE`)** — full `BrandResponse` JSON, 24h TTL.
   Key: `brand:v1:<canonical_domain>`. Bypassed with `?fresh=1` (gated by
   API tier).
2. **D1 (`brands` + related)** — durable source of truth. Always populated
   before KV.
3. **R2 (`ASSETS_BUCKET`)** — binary assets. Keys are
   `brands/<canonical>/<kind>/<content-hash>.<ext>`, so identical logos
   dedupe across re-extractions. Public via a `/v1/brands/:domain/logo`
   redirect rather than direct R2 URLs (so we can swap storage later).

**Stale-while-revalidate**: a cache hit that is >7 days old returns
immediately and enqueues a `REFRESH_QUEUE` message to re-extract in the
background. Hard miss synchronously runs a fast-path extraction (static
fetch only, no browser render) and returns; the Workflow continues to
upgrade the record in the background if the fast path was thin.

## Extraction pipeline

The `ExtractBrandWorkflow` runs as a Cloudflare Workflow so each step is
durable, retryable, and observable in the dashboard.

```mermaid
flowchart TD
    Start[Trigger: cache miss / refresh / queue] --> Norm[normalize-domain]
    Norm --> Robots[fetch-robots]
    Robots -->|disallowed| FailRobots[mark failed: robots]
    Robots -->|allowed| Fetch[fetch-html static]
    Fetch -->|2xx html| Parse[parse-head extractors]
    Fetch -->|3xx redirect| Follow[follow + record alias]
    Fetch -->|non-html / 4xx / 5xx| Render[browser-render]
    Parse --> Quality{quality high enough?}
    Quality -->|yes| Assets[fetch + normalise assets]
    Quality -->|no| Render[browser-render]
    Render --> ParseRendered[parse rendered DOM + screenshot]
    ParseRendered --> Assets
    Assets --> Palette[derive palette]
    Palette --> Enrich[AI enrichment optional]
    Enrich --> Persist[persist to D1 + R2]
    Persist --> Cache[populate KV]
    Cache --> Done[return BrandResponse]
```

### Step details

1. **normalize-domain** — lowercase, strip protocol, strip leading `www.`,
   IDN decode, validate via `tldts`, look up `domain_aliases`.
2. **fetch-robots** — `https://<domain>/robots.txt` via the polite
   fetcher. Cache parsed rules in KV for 24h. If our UA is disallowed for
   `/`, fail the job and persist the disallow so we don't retry for 7d.
3. **fetch-html** — `GET https://<domain>/` with `BrandbearBot/1.0
(+https://brandbear.org/bot)` UA. 10s timeout, 5MB cap, follow up
   to 3 redirects (recording each as a candidate alias).
4. **parse-head** — `HTMLRewriter` over the response, populating a partial
   `Brand` via per-element extractors (see `src/extract/`). Streamed —
   we never hold the full document in memory.
5. **browser-render** — `@cloudflare/puppeteer` session: navigate, wait
   for network-idle (with timeout), screenshot 1280×800, evaluate DOM to
   re-run extractors, capture computed `getComputedStyle(body)` colours.
6. **fetch-assets** — for each logo candidate, HEAD then GET; reject
   anything >2MB or non-image; compute content hash; upload to R2 under
   `brands/<canonical>/<kind>/<hash>.<ext>` (idempotent).
7. **derive-palette** — k-means (k=5) on either the logo (if vector,
   rasterise via `resvg-wasm`) or screenshot. Pick `primary` by
   contrast-against-white score, fall back to `<meta name="theme-color">`.
8. **enrich (AI, optional)** — only triggered if extraction quality
   <`medium`: summarise homepage text into a one-sentence description,
   reconcile name against schema.org Organization. Gated behind a flag
   and per-extraction budget.
9. **persist** — upsert `brands`, replace `brand_assets`/`socials`,
   write `extractions` row.
10. **populate-cache** — write `BrandResponse` JSON to KV.

### Failure modes

| Mode                       | Behaviour                                                    |
| -------------------------- | ------------------------------------------------------------ |
| robots disallow            | record, 7-day backoff, return 451-style structured error     |
| DNS / connection failure   | retry with exponential backoff (Workflow built-in), then 502 |
| 4xx                        | return what we have; mark `quality: low`                     |
| TLS error                  | one-shot retry without SNI sanity, then fail                 |
| HTML size cap exceeded     | switch to Browser Render and parse the rendered DOM          |
| Browser Render unavailable | return whatever the static fetch produced                    |
| Asset > 2MB                | skip that asset, keep going                                  |

## Request flow

```mermaid
flowchart LR
    Req[GET /v1/brands/:domain] --> Auth[validate API key + RL_PUBLIC]
    Auth --> Norm[canonicalise domain]
    Norm --> KV{KV hit?}
    KV -->|fresh| ReturnKV[200 source=cache]
    KV -->|stale| ReturnStale[200 source=cache + enqueue refresh]
    KV -->|miss| D1{D1 hit?}
    D1 -->|hit fresh| HydrateKV[populate KV + 200]
    D1 -->|miss / stale| Sync[synchronous fast-path extract]
    Sync --> Persist[persist] --> ReturnFresh[200 source=fresh]
    Sync -->|background| Wf[EXTRACT_WORKFLOW upgrade]
```

## Politeness & abuse prevention

- **UA**: `BrandbearBot/1.0 (+https://brandbear.org/bot)`. The bot
  page describes purpose and provides an opt-out email.
- **robots.txt**: respected for the canonical UA and `*`. Disallows are
  honoured and cached.
- **Per-origin rate limit (`RL_ORIGIN`)**: max 1 request / 2s / origin
  during scrape. Workflow steps coordinate via KV token bucket.
- **Egress IP awareness**: CF Workers share egress IPs — if a target
  blocks us, we don't retry against the whole IP pool. Failure is
  cached.
- **Per-API-key rate limit (`RL_PUBLIC`)**: tiered (free / pro). 429 with
  `Retry-After`.
- **Asset size cap**: 2MB per asset, 10MB total per extraction.
- **Recursion cap**: a single extraction fetches the homepage + favicon +
  manifest + up to 8 icon/logo assets — never crawls further pages.

## Environment / secrets

| Name                 | Where                   | Notes                                                                                                                            |
| -------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `REFRESH_SECRET`     | `wrangler.jsonc` secret | Bearer token gating `POST /v1/brands/:domain/refresh`. Stop-gap until API keys + `RL_PUBLIC` land. Without it the endpoint 401s. |
| `API_KEY_SALT`       | `wrangler.jsonc` secret | HMAC salt for API key hashing (not yet wired)                                                                                    |
| `BOT_CONTACT_EMAIL`  | `wrangler.jsonc` vars   | Surfaced in UA / `/bot` page                                                                                                     |
| `PUBLIC_ORIGIN`      | `wrangler.jsonc` vars   | Customer-facing origin, e.g. `https://brandbear.org` — used to build asset URLs                                                  |
| `AI_GATEWAY_ID`      | `wrangler.jsonc` vars   | AI Gateway routing target (not yet wired)                                                                                        |
| `ENRICHMENT_ENABLED` | `wrangler.jsonc` vars   | Flag for the AI step (not yet wired)                                                                                             |

## Path alias

`~/` → `./src/` across runtime and tests (workshop convention).

## Style & conventions

See [../../../plans/style-guide.md](../../../plans/style-guide.md) and
[../../../plans/toolchain.md](../../../plans/toolchain.md).

## Open architecture questions

Tracked in [`./roadmap.md`](./roadmap.md) under **Open questions**.
