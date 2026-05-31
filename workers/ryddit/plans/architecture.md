# Architecture

**ryddit** turns Reddit links into rich link-preview embeds for crawlers
(Discord, Telegram, Slack, Twitter), modelled on
[`fxreddit`](https://github.com/MinnDevelopment/fxreddit) / `rxddit.com`. It is
a Cloudflare Worker built on Hono.

## Request flow

```
GET /r/:sub/comments/:id/:slug?  (and short / share / comments variants)
        │
   isCrawler(User-Agent)?
        ├── no  → 302 redirect to https://www.reddit.com<path>   (no Reddit API call)
        └── yes → fetch .json → parse → render OG/Twitter HTML    (200, 1-day cache)
                     on failure → minimal fallback embed (404 / 502, no-store)
```

The post routes are wrapped by Hono's `cache()` middleware (`hono/cache`), keyed
by URL **partitioned on crawler-vs-browser** so a cached crawler embed is never
served to a browser. Only the crawler's 200 is cacheable; browser 302s aren't.

A global `trimTrailingSlash` middleware 301-redirects `…/slug/` → `…/slug`
(Reddit permalinks usually carry a trailing slash, which otherwise 404s).

Browsers never trigger a Reddit fetch — they're redirected immediately. Only
crawlers cost an upstream request, and those responses are edge-cached.

## Layers

| Path                      | Responsibility                                                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`            | Worker entry — exports `{ fetch: app.fetch }`.                                                                                                          |
| `src/router.ts`           | All Hono routes; `trimTrailingSlash` + the post-route `cachePost` middleware; `buildEmbed` builds embeds; oEmbed and `/v/` inlined into their handlers. |
| `src/middleware/cache.ts` | `cachePost` — the `cache()` middleware (crawler/browser-partitioned key).                                                                               |
| `src/reddit/client.ts`    | **The Reddit access boundary.** Exported fetch functions + the v1 unauthenticated transport (`fetchListing`).                                           |
| `src/reddit/schema.ts`    | zod schemas for the consumed subset of Reddit JSON; types derived via `z.infer`.                                                                        |
| `src/reddit/parse.ts`     | `parsePost(response) → Post \| null` — normalizes raw JSON into the embed model.                                                                        |
| `src/embed/*`             | `render.tsx` (`Post → HTML` via Hono JSX), `oembed.ts` (oEmbed JSON + discovery href).                                                                  |
| `src/utils/*`             | `crawler.ts` (UA detection), `permalink.ts` (`parsePermalink`), `hono.ts` (app factory).                                                                |
| `src/constants.ts`        | Shared constants (`REDDIT_BASE`, `PERMALINK_PATTERN`, `CRAWLER_PATTERNS`).                                                                              |

## Reddit data (v1: unauthenticated)

v1 fetches public `.json` from `https://www.reddit.com` with browser-like
headers and `raw_json=1`, exactly as fxreddit does — deliberately, to confirm
whether Reddit's anti-scraping change actually blocks this path. See
[decisions](./decisions.md). All access goes through the `~/reddit/client`
module (one private `fetchListing` transport) so a Phase-2 OAuth implementation
(`oauth.reddit.com` + bearer token, cached in a `TOKENS` KV namespace) swaps in
there with no caller churn.

Fetching reuses `safeFetch` from `@result/fetch` (schema validation + timeout →
a discriminated `FetchError`), handled with `matchErrorPartial` from
`better-result`. Status mapping: `403`/`429` → likely blocked/rate-limited,
`404` → not found.

## Post model & media

`parsePost` classifies each post as `text | image | gallery | video | link`,
decodes Reddit's `&amp;`-escaped URLs, resolves galleries via `media_metadata`,
and reads `media.reddit_video.fallback_url` for video. NSFW posts withhold their
thumbnail (rendered as text/link with a 🔞 title).

**Video:** `og:video` points at `<origin>/v/<id>`, which 302-redirects to
Reddit's fallback MP4. Audio is **not** muxed in v1, so inline video may be
muted (known limitation).

## oEmbed

The HTML advertises `<link rel="alternate" type="application/json+oembed">`
pointing at `/oembed`, with byline data (`u/author`, `r/subreddit`) carried as
query params so the endpoint is stateless. Drives Discord's byline/provider line.

## Conventions

Follows the root [style guide](../../../plans/style-guide.md): `~/*` → `src/*`,
`better-result` for errors, zod as the schema source of truth, `tsgo` typecheck.
HTML is built with Hono JSX (`hono/jsx`, auto-escaping — `tsconfig` sets
`jsx: react-jsx` + `jsxImportSource: hono/jsx`). No DOM lib (`lib: ["ESNext"]`)
so the workerd runtime globals type correctly.
