# Decisions

`brandbear`-specific architecture decisions. Workshop-wide decisions live in
[../../../plans/decisions.md](../../../plans/decisions.md).

Format:

```
## YYYY-MM-DD — Title

**Context**: why this came up
**Decision**: what we chose
**Consequences**: what changes / what we accept
```

---

## 2026-05-15 — Review hardening pass

**Context**: First PR review surfaced a handful of silent correctness and
abuse-surface issues in the scaffold. Addressing them before merge.

**Decision**:

- **URL scheme allowlist** — `lib/domain.resolveUrl` now rejects anything
  outside `http(s)`. All three extractor-local `absolute()` helpers
  (`html-meta`, `jsonld`, `manifest`) collapsed into this one resolver, so
  `javascript:` / `data:` URIs can't reach `BrandResponse` fields.
- **Manifest fetch** — added `fetchers/http.fetchJson` (content-type-gated to
  `application/(manifest|ld)?+json`) and routed `extractManifest` through it.
  `fetchHtml`'s `html`/`xml` gate was silently killing every spec-compliant
  manifest.
- **Logo candidates** — `og:image` / `twitter:image` are now pushed into the
  candidate set as `kind: 'logo'` (format inferred from extension); they're
  often the only logo signal a site exposes.
- **Domain validation** — `canonicaliseDomain` rejects inputs whose final
  label isn't alphabetic (e.g. `1.2.3.4`), so the worker can't be used as a
  bare-IP fetcher. `tldts` adoption still on the roadmap.
- **Source enums** — consolidated to two: `ExtractionMethodSchema`
  (`'static' | 'render'`, used in the D1 audit column) and
  `BrandResponseSourceSchema` (`'cache' | 'fresh'`, response field only).
  The conflated `ExtractionSourceSchema` (4-value mix of both concepts) is
  gone.
- **Persist / cache write isolation** — fresh-extraction writes
  (`persist`, `putCached`, `logExtraction`) moved into a single
  `persistAndCache` helper that swallows individual errors and runs via
  `ctx.waitUntil`. The client always gets the fresh response; storage
  failures log to `console.error` instead of producing an undocumented 500.
- **`/refresh` auth gate** — added a `REFRESH_SECRET` required secret. The
  endpoint returns 401 unless `Authorization: Bearer <secret>` matches
  (constant-time compare). Stop-gap until API keys + `RL_PUBLIC` land.
- **R2 asset key validation** — `/v1/assets/{key+}` now matches `key` against
  `/^brands\/[^/]+\/[a-z]+\/[\da-f]{64}\.[a-z]+$/` before hitting
  `ASSETS_BUCKET.get`, so callers can't probe arbitrary R2 keys via the
  catch-all route.

**Consequences**:

- A new `REFRESH_SECRET` secret must be set before `wrangler deploy` (and
  in `.dev.vars` for `wrangler dev`); without it `POST /refresh` returns
  401 `refresh_disabled`.
- Drizzle TS enum on `extractions.source` narrowed to `['render', 'static']`;
  the column type is still plain `text` so no SQL migration is required.
- `fetchHtml` and `fetchJson` share `readCapped` / `HTML_BYTE_CAP`, so a 5 MB
  manifest is still rejected.

---

## 2026-05-15 — Scaffolded `workers/brandbear/` with the static fast-path

**Context**: First implementation pass against the architecture plan. Goal
was the "Now" slice from the roadmap: scaffold + DB schema + KV cache +
synchronous static extractor + tests, with the rest of the pipeline stubbed
behind clean module boundaries.

**Decision**: Followed the `valor`-style worker shape — no Vite, no
framework — since brandbear is a pure JSON API. Single `OpenAPIHono` app
exposed via both a default `fetch` export and an `ApiWorker`
`WorkerEntrypoint` for future service bindings. Extractors (`html-meta`,
`socials`, `jsonld`, `manifest`, `logo-pick`) are pure functions taking
strings in and returning partial brand shapes; `run-static.ts`
orchestrates them. KV cache, R2 asset storage, and D1 schema are wired but
asset upload is not yet hooked into the request path — responses currently
point at source URLs.

Domain canonicalisation is hand-rolled (lowercase, strip `www`/protocol/path,
RFC 1035 label check) rather than depending on `tldts` — defer until we see
IDN or PSL-aware edge cases that actually matter.

The web app `compatibility_date` is pinned at `2026-05-14` because the
bundled `workerd` in the current `@cloudflare/vitest-pool-workers` only
supports up to that date. Bump together with the package.

**Consequences**:

- `bun run typecheck` and `bun run test` both green; 19 tests covering
  domain canonicalisation, HTML meta extraction, JSON-LD parsing, social
  classification, and logo scoring.
- D1 `database_id` and KV `id` in `wrangler.jsonc` are placeholder zeros —
  documented in `CLAUDE.md` that they must be replaced before any non-local
  deploy.
- Asset content-hash R2 path (`brands/<domain>/<kind>/<sha256>.<ext>`) and
  the public route `/v1/assets/{key+}` are in place; the upload step in the
  pipeline is the next thing to wire.
- LogTape and a proper polite-fetch rate limiter are deferred to "Next" —
  the scaffold uses raw `fetch` with a UA + byte cap and that's it.

---

## 2026-05-14 — Project kickoff: brand-information API on Cloudflare

**Context**: Exploring a Brandfetch / Logo.dev-style SaaS — given a domain,
return logo, name, colours, fonts, socials, description. The Cloudflare
Developer Platform (Workers + Browser Rendering + Workflows + KV + D1 + R2

- Workers AI) covers the full stack natively, so the "infra" cost is
  near-zero compared to running headless Chromium ourselves. Placeholder
  project name: `brandbear`.

**Decision**: Build as a single Cloudflare Worker (`workers/brandbear/`)
following the workshop's standard layout. Hono + `@hono/zod-openapi` for
the API surface, Drizzle/D1 as the durable index, KV as the hot path, R2
for binary assets, Cloudflare Browser Rendering for JS-heavy sites,
Cloudflare Workflows for the multi-step extraction pipeline. Workers AI
(via AI Gateway) for optional enrichment.

**Consequences**:

- Architecture documented in [`./architecture.md`](./architecture.md).
- Scope sequenced in [`./roadmap.md`](./roadmap.md) — week-one slice is
  the static fast-path only (no Workflow, no Browser Rendering, no AI).
- Project name is a placeholder. The `BrandbearBot` UA string and any
  customer-visible copy will need to change in lockstep if/when renamed.
- Politeness defaults (robots.txt honoured, per-origin RL, identifying
  UA with contact email) are non-negotiable from day one — adding them
  later is much harder than starting with them.
- Quality, not infra, is the moat — the golden test set
  (`__tests__/golden/`) is the primary measure of progress, not unit
  coverage.
