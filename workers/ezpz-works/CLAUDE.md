# CLAUDE.md

Guidance for Claude Code working in `workers/ezpz-works`.

## Summary

Landing page for **EZ.PZ Works**, a local, family-run landscaping company. Built
on [**EmDash**](https://emdashcms.com) — a full-stack CMS that installs as an
Astro integration and runs on Cloudflare Workers + D1 + R2 + KV. Server output
(`output: 'server'`), not static. The design is "Direction A — Rugged & Earthy"
from the Claude Design canvas: deep forest green (`#1e3a2b`) + terracotta
(`#b5532a`) on warm off-white, Archivo type, sharp corners. Single page (`/`)
composed of editable content blocks, plus a working free-quote form.

> A standalone `AGENTS.md` (the EmDash scaffold's generic guide) sits alongside
> this file. This `CLAUDE.md` is the monorepo-specific source of truth.

## How it is wired

- **astro.config.mjs** — the `emdash()` integration with `d1({ binding: 'DB' })`,
  `r2({ binding: 'MEDIA' })`, and one template-local plugin (`ezpz`). Archivo is
  self-hosted via the Astro fonts integration (bound to `--font-sans`). The
  Phosphor icon set is trimmed to `check`, `map-pin`, `phone`.
- **src/plugins/ezpz/index.ts** — the one plugin. Registers the four landing
  block types (`ezpz.hero`, `ezpz.trust`, `ezpz.services`, `ezpz.quote`) for the
  admin Portable Text editor, **and** owns the quote form: a `quote_requests`
  storage collection + a public `quote` route that validates with Zod and stores
  submissions.
- **src/components/Blocks.astro** — maps the `ezpz.*` block types to their Astro
  components and renders them through EmDash's `PortableText`.
- **src/components/blocks/{Hero,Trust,Services,Quote}.astro** — the block
  renderers. Each receives its block object as the `node` prop.
- **src/layouts/Base.astro** — header (EZ.PZ wordmark + primary menu + "Free
  quote" CTA), footer, `<head>` via `EmDashHead`, and the full base-layer token
  set. No dark mode (single brand).
- **src/styles/theme.css** — the Direction A brand tokens; the file to edit to
  re-theme.
- **seed/seed.json** — schema (the `pages` collection), site settings, the
  `primary` menu, and the home page authored as `ezpz.*` blocks.

## Critical rules

- **Content is CMS-managed, with a seed fallback.** `src/pages/index.astro`
  renders the published `home` page from EmDash when it exists (the
  `data-content-source` attribute reports `cms` vs `seed-fallback`), otherwise it
  falls back to the home blocks in `seed/seed.json` (single source of truth) so
  the page always renders. EmDash's runtime auto-seed applies the schema but
  **not** the seed content, so the editable Home page has to be bootstrapped:
    1. Complete the admin setup wizard at `/_emdash/admin`.
    2. `POST /_emdash/api/plugins/ezpz/ensure-home` — the plugin's idempotent
       bootstrap route creates the Home page in the CMS from `seed/seed.json`.
    3. Open the Home page in the admin, edit copy as needed, and **Publish**
       (publishing assigns the `home` slug and flips it live).
       After that, editing blocks in the admin updates the live page. (The plugin
       also wires `plugin:install`/`plugin:activate` hooks to do the same, but
       template-local plugins aren't always tracked in `_plugin_state`, so the route
       is the reliable trigger.)
- **The quote form is a public plugin route.** The `quote` route sets
  `public: true` so anonymous visitors can submit. Every other plugin route stays
  admin-session gated. Submissions land in the `ezpz` / `quote_requests` plugin
  storage collection (`_plugin_storage` table); read them with
  `ctx.storage.quote_requests.query(...)` or via the route.
- **No dark mode.** Unlike the stock EmDash templates, this is a fixed
  single-brand palette. Don't reintroduce `:root.dark` / theme-switcher logic.
- **No Tailwind.** EmDash themes style via CSS variables + scoped component
  `<style>` blocks. This worker follows that, not the monorepo's usual Tailwind
  convention. Re-theme through `theme.css` tokens.
- **`better-sqlite3` build is disabled** in `pnpm-workspace.yaml`
  (`allowBuilds`), per EmDash's own guidance — the worker runtime uses D1, not
  the native binding. The file-DB `emdash seed`/`content`/`doctor` CLIs need it
  built (and they target a local `data.db`, not the Worker's D1), so content is
  bootstrapped via the `ensure-home` route + admin publish instead.
- **`emdash-env.d.ts` is generated** on dev-server start (one type per
  collection). Don't hand-edit; it's excluded from oxfmt/oxlint.
- Formatting (`oxfmt`) and linting (`oxlint`) run from the monorepo root. The
  Block Kit field descriptors keep `type` first (EmDash idiom), which trips the
  `sort-keys` lint as a non-blocking warning.

## Commands

All run from the repo root (or with `pnpm --filter @workers/ezpz-works <script>`).

| Command                                        | Description                       |
| ---------------------------------------------- | --------------------------------- |
| `pnpm build:ezpz-works`                        | Build to `./dist/` via Turborepo  |
| `pnpm deploy:ezpz-works`                       | Deploy via wrangler (build first) |
| `pnpm --filter @workers/ezpz-works dev`        | Astro dev server (localhost:4321) |
| `pnpm --filter @workers/ezpz-works check`      | Type-check via `astro check`      |
| `pnpm --filter @workers/ezpz-works cf-typegen` | Regenerate worker types           |

The admin UI is at `http://localhost:4321/_emdash/admin` (first visit runs the
setup wizard to create an admin user).

## Deploy prerequisites

Needs a Cloudflare account with **D1, R2, KV** and (for plugin sandboxing)
Dynamic Workers — i.e. a paid Workers plan. The `ezpz` plugin is template-local
(trusted), so sandboxing isn't strictly required; `worker_loaders` can be removed
from `wrangler.jsonc` if Dynamic Workers are unavailable. Provision the bindings
(`wrangler d1 create ezpz-works`, `wrangler r2 bucket create ezpz-works-media`,
a KV namespace) and fill their ids into `wrangler.jsonc` before the first deploy.

## EmDash docs

EmDash is beta; its API post-dates the model's training cutoff. The scaffold
ships a docs MCP server (`.mcp.json` → `https://docs.emdashcms.com/mcp`,
`search_docs`) and agent skills in `.claude/skills/` (building-emdash-site,
creating-plugins, emdash-cli). Prefer those over recall when touching EmDash APIs.

## Plans

- [Architecture](./plans/architecture.md) — rendering model, blocks, the plugin, theming.
- [Roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions.
- [Testing](./plans/testing.md) — how the page and form are verified.
- [Decisions](./plans/decisions.md) — log of architectural choices.
