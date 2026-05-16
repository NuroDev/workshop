# Roadmap

## Now

In rough sequence. Each item is small enough to ship in a focused PR.

1. **R2 asset upload in the extraction pipeline.** The helpers
   (`fetchAssetBytes`, `sha256Hex`, `assetKey`, `putAsset`) and the public
   `/v1/assets/{key+}` route are in place; `runStaticExtraction` doesn't
   call them yet. Today `BrandResponse.logos[].url` echoes the source URL,
   which means we're a thin proxy. After this lands, `brand_assets` rows
   exist and `/v1/brands/:domain/logo` actually resolves.
2. **Golden test set.** 30 hand-picked domains in
   `__tests__/golden/domains.json`, tagged by category (SaaS, consumer,
   dev tools, finance, news, government). A `bun run test:golden` script
   (out of CI) hits the live worker and snapshots responses to
   `__tests__/golden/snapshots/<domain>.json`. This is our quality floor
   for every change after — without it, regressions are vibes-only.
3. **robots.txt honour.** `src/fetchers/robots.ts` — fetch `/robots.txt`
   on first contact with a domain, parse, cache in KV for 24h, honour
   disallows for `BrandbearBot` and `*`. Disallowed extractions persist
   a row in `extractions` with `status: 'failed'`, `error_code:
'robots_disallow'` and a 7-day cooldown before we retry.
4. **Per-origin scrape rate limit (`RL_ORIGIN`).** Token bucket in KV
   (one bucket per canonical origin, 1 req / 2s default). Blocks the
   pipeline when we'd hammer a single target — both fairness to
   site owners and self-preservation for our CF egress IP reputation.

## Next

In rough sequence again.

- **Browser Rendering fallback.** When the static extractor returns
  `quality: 'low'`, render with `@cloudflare/puppeteer`, screenshot
  1280×800, re-run extractors against the rendered DOM. Hard per-day
  cap on render-minutes (open question on the exact ceiling).
- **`ExtractBrandWorkflow`.** Once the pipeline is static →
  maybe-render → fetch-assets → palette → AI-enrich, it's too long for
  a sync request. Synchronous fast-path returns immediately; the
  Workflow upgrades the record in the background and re-populates KV.
- **Palette derivation.** `resvg-wasm` rasterise + k-means (k=5) on
  the chosen logo / screenshot. Theme-color fallback when extraction
  is too sparse. Wait until step 1 above so we have logos to derive
  from.
- **Stale-while-revalidate refresh queue.** `REFRESH_QUEUE` producer
  on KV hits older than 7d; consumer fires `ExtractBrandWorkflow`.
  Scheduled cron sweeps brands older than 30d.
- **API keys + `RL_PUBLIC` tiered rate limits.** `api_keys` table,
  hashed-key auth, tiered per-key limits, 429 with `Retry-After`.
  **Supersedes the current `REFRESH_SECRET` stop-gap** on the
  `/refresh` endpoint.
- **Trademark / takedown flow.** `POST /v1/brands/:domain/claim` and
  `/v1/brands/:domain/dispute`. Manual review for v1.
- **`/bot` page.** Describes the crawler, opt-out address, robots
  policy. Linked from the UA string. Cheap once the bot URL is real.

## Later

- **Search.** Tiny TF-IDF index over `brands.name` + `brands.description`,
  served from D1 with a per-query KV cache.
- **Webhooks.** `POST /v1/webhooks` to subscribe to brand-change events.
- **Self-hosted logo CDN.** Currently we redirect to R2 — at scale,
  mount a custom domain in front (e.g. `cdn.brandbear.org`).
- **Service binding API.** Expose `ApiWorker` to other workshop
  workers so `foundation` etc. can enrich user emails without a
  public round-trip.
- **AI enrichment.** Description summarisation, name canonicalisation,
  industry classification — gated by tier and per-key budget.
- **SDK.** Typed TS SDK published from `packages/@workers/brandbear-sdk/`.
- **Public landing page.** Probably a small Astro site on top of the
  Worker, or piggybacked on `workers/site/`.
- **PSL-aware domain canonicalisation.** Adopt `tldts` once a real
  IDN or multi-TLD case forces it. See decisions log.

## Done (v0 scaffold — PR #10)

Everything below is checked in on `brandbear`. Listed here so the Now
section stays focused on outstanding work.

- Worker scaffold matching `valor` shape (no Vite, pure JSON API).
- Bindings provisioned in `wrangler.jsonc`: `DB`, `CACHE`,
  `ASSETS_BUCKET`, `METADATA`. Placeholder ids must be replaced before
  remote deploy.
- First D1 migration: `brands`, `brand_assets`, `socials`,
  `domain_aliases`, `extractions`.
- Static fast-path extractor: `HTMLRewriter`-streamed parsing of OG /
  Twitter / `application-name` / `theme-color` / `<link rel=icon |
apple-touch-icon | mask-icon | manifest>` / JSON-LD `Organization` /
  social anchors. Title cleaner falls back to the domain stem.
- Logo candidate scoring (svg > png > webp > jpg > ico, larger sizes
  preferred, source-URL dedup).
- KV cache layer with 24h TTL, read-through + write-through.
- Polite fetcher on `@result/fetch`: identifying UA + byte caps +
  tagged `TooLargeError` / `WrongTypeError`.
- API surface: `GET/POST /v1/brands/:domain[/refresh]`, `GET
/v1/brands/:domain/logo`, `GET /v1/assets/:key+`, `/healthz`,
  `/version`, `/v1/openapi.json`.
- Review hardening (see `decisions.md` 2026-05-15): URL scheme
  allowlist, manifest content-type gating, `og:image` /
  `twitter:image` as logo candidates, bare-IP rejection,
  source-enum split, `persistAndCache` via `ctx.waitUntil`,
  `REFRESH_SECRET` auth gate, R2 asset-key path validation.
- 24 vitest tests covering domain canonicalisation, HTML meta,
  JSON-LD, social classification, logo picking, and title cleaning.

## Open questions

- **API key tier model.** Free tier: how many lookups/day? Risk of
  abuse-by-signup vs. friction of credit card requirement.
- **Asset hosting.** Workshop convention so far has been R2 behind
  the worker route (cf `foundation` avatars). At brandbear's read
  volume, is that fine, or do we need a CF-Cache-pinned custom
  domain?
- **De-duplication / canonical brand entity.** Today a "brand" is
  keyed by canonical domain. What about brands with multiple TLDs
  (`brand.com` + `brand.co.uk`)? Add a `brand_id` separate from
  `domain` and let many domains map to one brand?
- **Quality scoring.** Heuristic vs. learned. Start heuristic
  (high = name + description + ≥1 vector logo + palette; low =
  nothing but a favicon) and revisit once we have ≥1000 brands
  indexed.
- **Submitted overrides.** Brandfetch's edge is community-submitted
  corrections. Worth building a submission UI in v1, or wait?
- **Robots.txt UA name.** `BrandbearBot` is the placeholder. If we
  rebrand, the UA must change in lockstep with `/bot` page contents.
- **Trademark exposure.** What's the right structure — public
  takedown process + DMCA-style agent, or do we go further and
  require domain ownership verification before serving high-res
  assets? Legal posture TBD.
- **Browser Rendering cost ceiling.** Render minutes will dominate
  the bill once we hit the long tail. Hard cap per day? Per-tier?
- **Egress IP reputation.** If a high-traffic target blocks the CF
  egress pool, we're stuck. Plan B (residential proxy) is out of
  scope and ugly — for now, accept the failure and surface it
  cleanly.
