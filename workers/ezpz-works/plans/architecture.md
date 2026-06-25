# Architecture — `workers/ezpz-works`

## What this is

A one-page marketing site for **EZ.PZ Works**, a local landscaping company,
implementing "Direction A — Rugged & Earthy" from the Claude Design canvas
(`EZPZ Works Landing.dc.html`). Built on **EmDash**, a CMS that installs as an
Astro integration and runs on Cloudflare Workers.

## Stack

- **EmDash 0.22.x** (`emdash`, `@emdash-cms/cloudflare`) as an Astro integration.
- **Astro 7** with `output: 'server'` and the `@astrojs/cloudflare` adapter.
- **Cloudflare bindings**: `DB` (D1, content), `MEDIA` (R2, media), session KV,
  and `LOADER` (Worker Loader, for plugin sandboxing).
- **@astrojs/react** — pulled in by EmDash's admin UI (not used in the theme).
- **Archivo** self-hosted via the Astro fonts integration, bound to `--font-sans`.
- **Phosphor icons** (`astro-iconset` + `@iconify-json/ph`), trimmed to `check`,
  `map-pin`, `phone`.

## Rendering model

`src/worker.ts` re-exports EmDash's fetch + scheduled handlers and the
`PluginBridge` Durable Object. All routes are server-rendered. The single page:

```
src/pages/index.astro
  → getEmDashEntry('pages', 'home')   // published CMS content if present
  → else seed/seed.json home blocks    // fallback (single source of truth)
  → <Blocks value={content} />         // dispatch ezpz.* → block components
```

The wrapper carries `data-content-source="cms" | "seed-fallback"` so the active
source is visible in the markup.

### Getting content into the CMS (bootstrap)

EmDash's runtime auto-seed applies the schema but not the seed _content_, and the
`emdash seed` CLI targets a local `data.db`, not the Worker's D1. So the editable
Home page is bootstrapped at runtime: the `ezpz` plugin's idempotent
`ensure-home` route (`POST /_emdash/api/plugins/ezpz/ensure-home`) creates the
`pages/home` entry from `seed/seed.json` using `ctx.content.create` (the plugin
declares `content:write`). `ctx.content.create` lands a **draft**; publishing it
in the admin assigns the `home` slug and makes it live, after which
`index.astro` renders from the CMS. `plugin:install`/`plugin:activate` hooks call
the same routine, but template-local plugins aren't reliably tracked in
`_plugin_state`, so the route is the dependable trigger.

`Blocks.astro` maps `ezpz.*` block types to Astro components and renders them
through EmDash's `PortableText` (`components.type`). Each block component takes
its block object as the `node` prop.

### Content model (seed/seed.json)

- `pages` collection (`title`, `content` portable text) — EmDash's content home.
- Site settings: `title` "EZ.PZ Works", `tagline`.
- `primary` menu: Services, Why us.
- The `home` page is authored as four blocks: `ezpz.hero`, `ezpz.trust`,
  `ezpz.services`, `ezpz.quote`.

### The `ezpz` plugin (`src/plugins/ezpz/index.ts`)

One template-local (trusted) plugin, registered in `astro.config.mjs`. It does
two things:

1. **Block registration** — `admin.portableTextBlocks` defines the four block
   types so editors can insert/edit them in the admin Portable Text editor. Field
   descriptors use Block Kit (`text_input`, `repeater`, `toggle`). Block Kit has
   no object groups / media pickers, so nested shapes are flattened and images
   are hand-entered URLs (blank → labelled placeholder panel).
2. **Quote form capture** — a `quote_requests` storage collection (indexed on
   `createdAt`, `status`, `service`) and a `quote` route. The route is
   `public: true` (anonymous submission), validates the body against
   `QuoteRequestSchema` (Zod), and `put`s a record into storage. `SERVICE_OPTIONS`
   and `QuoteRequestSchema` are exported and reused by `Quote.astro`.

### Quote form flow

`Quote.astro` renders the form and a `<script>` that `fetch`-POSTs JSON to
`/_emdash/api/plugins/ezpz/quote`, then swaps the form for a success panel (or
shows an inline error). Submissions persist to `_plugin_storage`
(`plugin_id='ezpz'`, `collection='quote_requests'`). The form is JS-enhanced;
without JS it does not submit (acceptable for v1 — see roadmap).

## Theming

Fixed single-brand palette (no dark mode). Tokens live in `src/styles/theme.css`
(the re-theme surface) and a matching default set in `Base.astro`'s `@layer base`.
Key tokens: `--color-forest` (#1e3a2b), `--color-primary` terracotta (#b5532a),
`--color-bg` (#f6f3ec), `--radius` 2px. Styling is CSS variables + scoped
component `<style>` blocks — **no Tailwind** (EmDash's convention).

## Files

```
astro.config.mjs              emdash() integration, fonts, icons, plugin
wrangler.jsonc                bindings (DB/MEDIA/LOADER), cron, name
seed/seed.json                schema + settings + menu + home blocks
src/worker.ts                 EmDash fetch/scheduled + PluginBridge DO
src/live.config.ts            EmDash live collection loader (boilerplate)
src/layouts/Base.astro        header, footer, head, base tokens
src/styles/theme.css          Direction A brand tokens
src/components/Blocks.astro    ezpz.* → component dispatch
src/components/blocks/*.astro  Hero, Trust, Services, Quote
src/plugins/ezpz/index.ts     blocks + quote storage/route
src/pages/index.astro          home (CMS or seed fallback)
src/pages/404.astro            not-found
```
