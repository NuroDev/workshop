# CLAUDE.md

**ryddit** is a Cloudflare Worker (Hono) that turns Reddit links into rich
link-preview embeds for crawlers (Discord, Telegram, …) and redirects real
browsers to Reddit — a modernised, fxreddit-style service. v1 fetches public
`.json` **unauthenticated** by design (to test whether Reddit's anti-scraping
change blocks it); OAuth is deferred behind the `~/reddit/client` module.

## Critical rules

- **All Reddit access goes through `~/reddit/client`** functions
  (`src/reddit/client.ts`). Keep the OAuth swap (Phase 2) localized there — don't
  fetch Reddit elsewhere.
- **Browsers must redirect before any Reddit fetch.** Each post route checks
  `isCrawler` first; only crawlers cost an upstream request.
- **Caching is the `cache()` middleware** (`cachePost` in `src/middleware/cache.ts`),
  keyed per crawler-vs-browser so a crawler embed is never served to a browser.
  Keep that partitioning if you touch it.
- **Schema is the source of truth**: extend `src/reddit/schema.ts` (zod) and
  derive types; keep consumed fields optional so messy Reddit payloads parse.
- **HTML is Hono JSX** (`render.tsx`); `tsconfig` sets `jsxImportSource: hono/jsx`.
- **No DOM lib** (`tsconfig` `lib: ["ESNext"]`) so workerd globals like
  `caches.default` type correctly. Don't re-add DOM.

## Commands

| Command           | Description                                               |
| ----------------- | --------------------------------------------------------- |
| `pnpm cf-typegen` | Regenerate `worker-configuration.d.ts`                    |
| `pnpm deploy`     | Deploy to Cloudflare                                      |
| `pnpm dev`        | Local dev with `wrangler dev`                             |
| `pnpm test`       | Run vitest once                                           |
| `pnpm test:watch` | Run vitest in watch mode                                  |
| `pnpm typecheck`  | Type-check via `tsgo` against `tsconfig` + tests tsconfig |

Run `check` / `format` / `lint` from the monorepo root, not this directory.

## Plans

- [architecture](./plans/architecture.md) — request flow, layers, Reddit data, media, oEmbed
- [roadmap](./plans/roadmap.md) — Now / Next (Phase 2 OAuth) / Later / open questions
- [testing](./plans/testing.md) — Vitest + MSW setup, fixtures, coverage
- [decisions](./plans/decisions.md) — unauthenticated v1, video proxy, redirect-first, no DOM lib
