# Decisions

## 2026-05-31 — Trailing-slash redirect

**Context** Reddit permalinks usually carry a trailing slash
(`…/created_knodiq…/`), which didn't match the `:slug?` route and 404'd.

**Decision** Add Hono's `trimTrailingSlash()` globally (default mode: on a 404
for a `…/` GET, 301-redirect to the trimmed path). `parsePermalink` moved to
`~/utils/permalink` with its own tests.

**Consequences** A trailing-slash URL costs one extra 301 hop; crawlers follow
it. Root `/` and extension-bearing single-segment ids are unaffected.

## 2026-05-31 — Hono `cache()` middleware + JSX (supersedes the `html` helper)

**Context** v1 used a hand-rolled `withEdgeCache` helper and Hono's `html`
tagged-template helper for HTML.

**Decision** Per owner feedback: (1) replace `withEdgeCache` with Hono's
`cache()` middleware (`hono/cache`) on the post routes, with a `keyGenerator`
that partitions the cache key by crawler-vs-browser — necessary because the
middleware runs `cache.match` before the handler, so without it a cached crawler
200 would be served to a browser. (2) Replace the `html` helper (and `meta.ts`)
with Hono JSX (`render.tsx`); `tsconfig` sets `jsx: react-jsx` +
`jsxImportSource: hono/jsx`.

**Consequences** `src/utils/cache.ts` deleted (`cacheControlFor`/`withEdgeCache`
gone); the middleware sets `Cache-Control` and caches only 200s, so per-status
TTLs collapse to "200 → 1 day, everything else uncached" (error embeds set
`no-store` themselves). `caches.open()` (used by the middleware) is supported on
Workers. JSX renders void tags as `<meta .../>`; tests assert against that form.
Router tests pass an `ExecutionContext` (the middleware's `waitUntil`).

## 2026-05-30 — Code organization: utils, RedditClient class, Hono `html`

**Context** Initial v1 used a `src/lib/` dir, a `createRedditClient()` factory
behind an interface, separate `src/routes/*` handler modules, and template-string
HTML with a hand-rolled `escapeHtml`.

**Decision** Consolidate per owner feedback: `src/lib/` → `src/utils/`; the
Reddit client is a set of exported module functions (a static-method class was
tried but oxlint's `no-extraneous-class` flags it, so we reverted to functions);
route handler logic lives in `src/router.ts` (oEmbed and `/v/` inlined into their
handlers; the post pipeline kept as local helpers since it's shared 4×); all
HTML built with Hono's `html` helper, which auto-escapes interpolations
(`escapeHtml` removed as redundant).

**Consequences** One fewer indirection layer. Note: oxfmt formats embedded HTML
inside `html\`\``templates (splits`<meta>` across lines), so tests normalize
whitespace before asserting on tag strings.

## 2026-05-30 — Unauthenticated v1, OAuth deferred behind a client boundary

**Context** Reddit's "Protecting communities from scrapers and platform abuse"
policy is deprecating unauthenticated `.json` access — the exact path fxreddit
depends on. App-only OAuth (`client_credentials` → `oauth.reddit.com`) is the
sanctioned long-term path.

**Decision** Ship v1 using the same **unauthenticated** `.json` fetch as
fxreddit (browser-like UA, `raw_json=1`), to empirically confirm whether the
policy change actually blocks it before investing in OAuth. All Reddit access
goes through the `RedditClient` class (`src/reddit/client.ts`) so an OAuth
implementation is a localized swap.

**Consequences** Zero credentials/bindings needed for v1; it may simply stop
working if Reddit has already locked down — which is the signal to do Phase 2.
LogTape logs `403`/`429` distinctly so the experiment is observable in prod.

## 2026-05-30 — Video served via `/v/` proxy, audio not muxed

**Context** `v.redd.it` videos are DASH with a separate audio track. Muxing on a
Worker is CPU-heavy and complex.

**Decision** `og:video` points at `<origin>/v/<id>`, which 302-redirects to
Reddit's fallback MP4 (matching fxreddit). No audio muxing in v1.

**Consequences** Inline video may be muted in Discord. Acceptable for v1;
revisit with a muxing pass (see [roadmap](./roadmap.md)) if wanted.

## 2026-05-30 — Browsers redirect before any Reddit fetch

**Context** Only crawlers need embed HTML; humans should land on Reddit.

**Decision** `handlePost` checks `isCrawler(User-Agent)` first and 302-redirects
non-crawlers using a Reddit URL built from route params — no API call. Crawler
responses are wrapped in `withEdgeCache`.

**Consequences** Human traffic costs no upstream requests or latency and never
touches the cache; the cache only ever holds crawler embed HTML, so there's no
risk of serving a cached embed to a browser (or vice versa).

## 2026-05-30 — No DOM lib

**Context** `caches.default` (and other workerd globals) were shadowed by the
auto-included DOM `lib`, which types `caches` as the standard `CacheStorage`.

**Decision** Set `lib: ["ESNext"]` in `tsconfig.json` so the workerd runtime
types from `worker-configuration.d.ts` define the web globals.

**Consequences** Canonical Workers typing; `caches.default` resolves. New
browser-only APIs must come from the runtime types, not DOM.
