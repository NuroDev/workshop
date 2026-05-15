# Roadmap

## Now

- **Scaffold the worker.** `workers/brandbear/` with `package.json`,
  `wrangler.jsonc`, `tsconfig.json`, `vite`/`vitest` config, `src/worker.ts`
  Hono "hello" handler, and `.dev.vars.example`. Match `foundation` layout.
- **Provision bindings.** `DB` (D1), `ASSETS_BUCKET` (R2), `CACHE` (KV).
  Defer `BROWSER`, `AI`, `EXTRACT_WORKFLOW`, `REFRESH_QUEUE` until they're
  needed.
- **First D1 migration.** `brands`, `brand_assets`, `socials`,
  `domain_aliases`, `extractions`. No `api_keys` yet — auth comes later.
- **Static fast-path extractor.** `GET /v1/brands/:domain` runs
  `fetch` + `HTMLRewriter` parsers (`html-meta`, `icons`, `manifest`,
  `theme-color`, `socials`, `jsonld`) and returns a `BrandResponse`. No
  Workflow, no Browser Rendering yet — synchronous, in-request.
- **R2 asset normalisation.** Fetch logo candidates, content-hash, upload,
  serve via `/v1/brands/:domain/logo`.
- **KV cache layer.** Read-through + write-through, 24h TTL.
- **Golden test set.** 30 hand-picked domains across categories
  (SaaS, consumer, dev tools, finance, news, government). Snapshot the
  fast-path output; this is our quality floor.

## Next

- **Workflow extraction.** Move the pipeline into `ExtractBrandWorkflow`,
  make synchronous requests kick off async upgrades for thin results.
- **Browser Rendering fallback.** When static extraction yields
  `quality: low`, render with headless Chromium, screenshot, re-extract.
- **Palette derivation.** `resvg-wasm` rasterise + k-means; theme-color
  fallback.
- **Stale-while-revalidate refresh queue.** `REFRESH_QUEUE` producer +
  consumer wired up; scheduled cron sweeps brands older than 30d.
- **API keys + rate limiting.** `api_keys` table, hashed-key auth,
  `RL_PUBLIC` tiered limits, 429 with `Retry-After`.
- **Trademark / takedown flow.** `POST /v1/brands/:domain/claim` and
  `/v1/brands/:domain/dispute`. Manual review for v1.
- **Bot page.** `/bot` describes the crawler, opt-out address, robots
  policy. Linked from the UA string.

## Later

- **Search.** Tiny TF-IDF index over `brands.name` + `brands.description`,
  served from D1 with a per-query KV cache.
- **Webhooks.** `POST /v1/webhooks` to subscribe to brand-change events.
- **Self-hosted logo CDN.** Currently we redirect to R2 — at scale, mount
  a custom domain in front (e.g. `cdn.brandbear.org`).
- **Service binding API.** Expose `ApiWorker` to other workshop workers
  so `foundation` etc. can enrich user emails without a public round-trip.
- **AI enrichment.** Description summarisation, name canonicalisation,
  industry classification — gated by tier and per-key budget.
- **SDK.** Typed TS SDK published from `packages/@workers/brandbear-sdk/`.
- **Public landing page.** Probably a small Astro site on top of the
  Worker, or piggybacked on `workers/site/`.

## Open questions

- **API key tier model.** Free tier: how many lookups/day? Risk of
  abuse-by-signup vs. friction of credit card requirement.
- **Asset hosting**: Workshop convention so far has been R2 behind the
  worker route (cf `foundation` avatars). At brandbear's read volume, is
  that fine, or do we need a CF-Cache-pinned custom domain?
- **De-duplication / canonical brand entity.** Today a "brand" is keyed
  by canonical domain. What about brands with multiple TLDs (`brand.com`
    - `brand.co.uk`)? Add a `brand_id` separate from `domain` and let many
      domains map to one brand?
- **Quality scoring**: heuristic vs. learned. Start heuristic
  (high = name + description + ≥1 vector logo + palette; low = nothing
  but a favicon) and revisit once we have ≥1000 brands indexed.
- **Submitted overrides.** Brandfetch's edge is community-submitted
  corrections. Worth building a submission UI in v1, or wait?
- **Robots.txt UA name.** `BrandbearBot` is the placeholder. If we
  rebrand, the UA must change in lockstep with `/bot` page contents.
- **Trademark exposure.** What's the right structure — public takedown
  process + DMCA-style agent, or do we go further and require domain
  ownership verification before serving high-res assets? Legal posture
  TBD.
- **Browser Rendering cost ceiling.** Render minutes will dominate the
  bill once we hit the long tail. Hard cap per day? Per-tier?
- **Egress IP reputation.** If a high-traffic target blocks the CF egress
  pool, we're stuck. Plan B (residential proxy) is out of scope and ugly
  — for now, accept the failure and surface it cleanly.
