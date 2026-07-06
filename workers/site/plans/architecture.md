# Architecture

Personal portfolio/blog site for `nuro.dev`, built with Astro 6 + Preact + TailwindCSS v4 and deployed as a Cloudflare Worker via the Astro Cloudflare adapter.

## Rendering model

- `output: 'static'` — most pages prerender at build time.
- Server-rendered endpoints opt out via `export const prerender = false` (e.g. `src/pages/universe.ts`, `src/pages/presence.ts`).
- `prerenderEnvironment: 'node'` so prerender-time endpoints (e.g. OG image generation) can use Node APIs.

## Entry points

- `src/worker.ts` — Worker entrypoint. Delegates `fetch` to `@astrojs/cloudflare/entrypoints/server` and re-exports the `Dora` and `Universe` Durable Objects.
- `astro.config.ts` — Astro + Vite config. Registers the `cloudflare` adapter, MDX, Preact, sitemap, robots.txt, fontsource Inter, and a custom `base64()` Vite plugin that resolves any `?base64` import to a data URI.
- `src/content.config.ts` — Astro content collections (see below).

## Bindings (`wrangler.jsonc`)

- **Durable Objects**: `DORA` → `Dora`, `UNIVERSE` → `Universe` (both SQLite-backed via `new_sqlite_classes` in migration `v1`).
- **Vars**: `DISCORD_USER_ID`.
- **Secrets (required)**: `DORA_DISCORD_BOT_TOKEN`.
- **Compatibility**: `2025-12-17` with `nodejs_compat`.
- **Route**: `nuro.dev` (custom domain), preview URLs enabled.
- **Observability**: logs + traces enabled.
- **Cache**: Workers Cache tier enabled (`cache.enabled`). This only affects responses produced by Worker code — the `prerender = false` routes. Prerendered pages, static assets, and OG images are served by the `ASSETS` binding and bypass the Worker entirely (cached per `public/_headers`), so the tier does not touch them. Of the three dynamic routes, `/presence` and `/universe` are `101` WebSocket upgrades and inherently non-cacheable; the homepage (`/`) returns a `200` embedding a live Discord presence snapshot and is cached via Astro route caching (see below).

## Route caching

Astro's route caching (stable since Astro 7.0) drives the homepage cache instead of hand-set response headers. `astro.config.ts` registers the Cloudflare provider (`cacheCloudflare()` from `@astrojs/cloudflare/cache`) under `cache.provider`, and `routeRules` maps `/` to `{ maxAge: 60, swr: 300 }`. The provider emits `Cloudflare-CDN-Cache-Control` and `Cache-Tag` headers so the Workers Cache tier serves hits from the edge without re-invoking the Worker; it also auto-tags each response with its path for `ctx.cache.purge()` invalidation. Caching the homepage is safe because its only per-request data — the Discord presence snapshot — is passed as the `initial` prop to `client:load` widgets that immediately reconnect to the `Dora` DO over WebSocket, so a slightly stale snapshot self-corrects on hydration.

## Durable Object: `Universe`

`src/durable-objects/universe.ts` — WebSocket-based DO that broadcasts "meteor wave" animations to all connected clients.

1. Client `useUniverse` hook → `GET /universe` → proxied to the `Universe` DO.
2. DO accepts the WebSocket and sends a `Hello` message containing the initial wave + heartbeat interval.
3. DO alarm fires every 8s and broadcasts a new meteor wave to every open connection.
4. Client (`src/hooks/use-universe.ts`) reconnects up to 3 times and prunes expired meteors.

## Durable Object: `Dora`

`src/durable-objects/dora.ts` — Discord presence integration using the `@discord/listener` package. The class extends `DoraListener` and reads `DORA_DISCORD_BOT_TOKEN` from env. The `useDora` hook (`src/hooks/dora.ts`) connects to `/presence` over WebSocket to stream live Discord presence into widget components.

## Content collections (`src/content.config.ts`)

- **events** — JSON files in `src/content/events/` (timeline entries: date, icon, title).
- **posts** — MDX/MD files in `src/content/posts/` (frontmatter: `publishedAt`, `description`, `icon`, `draft`, `archived`).
- **socialLinks** — JSON files in `src/content/social-links/`.

## OG image generation

`src/pages/og.png.ts` and `src/pages/posts/[...slug]/og.png.ts` call `@cf-wasm/og`'s `ImageResponse.async()` from a Node prerender entry point. Inter is loaded per route via `GoogleFont` at the weights each template uses.

## Frontend stack

- **Astro** 6 with the Cloudflare adapter (`output: 'static'`, `prerenderEnvironment: 'node'`).
- **Preact** as the UI framework (`jsxImportSource: 'preact'`).
- **TailwindCSS** v4 via `@tailwindcss/vite` plus `@tailwindcss/typography`.
- **Lightning CSS** as the Vite CSS transformer.
- **lucide-preact** for icons; `cnfast` for the `cn` class-merge helper (imported directly at each call site).
- **Markdown**: custom rehype/remark plugin set in `src/utils/markdown.ts`; syntax highlighting via `rehype-pretty-code` (Astro's built-in highlighter is disabled).

## Birthday confetti

`src/components/Confetti.tsx` is a `client:only="preact"` island mounted in `Document.astro` (alongside `Meteors`). On hydration it calls `isBirthday(new Date(), BIRTHDAY)` from `src/utils/birthday.ts` against the visitor's local clock. If the date matches, 250 confetti pieces (125 per corner) launch from the bottom-left and bottom-right corners of the viewport in party-popper arcs: each piece fires upward and inward, decelerates to a per-piece apex, then falls back down under gravity and exits through the bottom edge. The effect completes visually by ~5.6 s and the component unmounts at 6.5 s (`CONFETTI_LIFETIME_MS`). On any other day the component returns `null` immediately, so the static HTML is byte-identical year-round. The `BIRTHDAY` placeholder constant (`{ day: 9, month: 8 }`) lives in `src/constants.ts` with a `TODO(@nuro)` comment. The `@keyframes confetti` animation (0%/45%/85%/100% frames with per-segment timing functions) and `--animate-confetti-effect` registration live in the `@theme` block of `src/styles/global.css`; per-piece apex, drift, and spin are driven by inline CSS custom properties.

## Source layout

- `src/assets/`, `src/components/`, `src/layouts/`, `src/styles/`, `src/types/` — Astro/Preact UI surface.
- `src/content/` + `src/content.config.ts` — content collections.
- `src/durable-objects/` — `dora.ts`, `universe.ts`.
- `src/hooks/` — `dora.ts`, `use-universe.ts` (client-side Preact hooks).
- `src/pages/` — Astro pages and endpoints (`og.png.ts`, `presence.ts`, `universe.ts`, `rss.xml.ts`, `site.webmanifest.ts`, `posts/`).
- `src/utils/` — runtime-agnostic helpers (`birthday.ts`, `content.ts`, `dora.ts`, `markdown.ts`).
- `src/constants.ts`, `src/env.d.ts`, `src/worker.ts`.

## Conventions

- **Path alias**: `~/` → `./src/`.
- **TypeScript**: extends `astro/tsconfigs/strictest` plus `@total-typescript/ts-reset`.
- **Dev server**: allows host `astro.dev.local`.
