# Decisions

Architecture decision log for `workers/ezpz-works`. Newest entries on top.

Format:

```
## YYYY-MM-DD — Title

**Context**: why this came up
**Decision**: what we chose
**Consequences**: what changes / what we accept
```

---

## 2026-06-24 — Build on EmDash via the official marketing scaffold

**Context**: The brief was a landscaping landing page built as an Astro app with
EmDash as the CMS. EmDash is beta and installs as an Astro integration with its
own required bindings, server output, and content model — quite different from the
static `ios-app-landing` template.

**Decision**: Scaffold with `npm create emdash@latest --template cloudflare:marketing`
and port "Direction A" onto it, rather than hand-cloning another worker. Reconcile
into the monorepo (rename to `@workers/ezpz-works`, drop the nested
`pnpm-workspace.yaml`, fold its `allowBuilds` + `minimumReleaseAgeExclude` into the
root config, catalog-align Astro/wrangler where versions matched).

**Consequences**: The worker tracks EmDash's beta shape and the docs MCP /
`.claude/skills` it ships. `emdash`, `@emdash-cms/*`, `@astrojs/react@6` and
`astro@7` are exempted from the 3-day `minimumReleaseAge`; `better-sqlite3` build
is disabled.

## 2026-06-24 — No Tailwind; theme via EmDash CSS variables

**Context**: The monorepo defaults to TailwindCSS, but the EmDash theme styles via
CSS custom properties + scoped component `<style>` blocks.

**Decision**: Follow EmDash's convention — Direction A brand tokens in
`src/styles/theme.css` and component-scoped styles. No Tailwind in this worker.

**Consequences**: Diverges from the house Tailwind convention, but stays idiomatic
to the framework actually in use and keeps the theme in one re-brandable file.

## 2026-06-24 — Fixed single-brand palette, no dark mode

**Context**: The stock EmDash templates ship a dark-mode palette + cookie theme
switcher. EZ.PZ Works is one brand with a fixed identity.

**Decision**: Strip dark mode and the theme switcher; bake the Direction A palette
as the only theme.

**Consequences**: Simpler `Base.astro`; don't reintroduce `:root.dark` logic.

## 2026-06-24 — Quote form: public plugin route into plugin storage

**Context**: EmDash has no built-in form primitive. Submissions need a public
endpoint and somewhere queryable to land.

**Decision**: A template-local `ezpz` plugin owns a `quote_requests` storage
collection and a `quote` route marked `public: true`, validated with a shared Zod
schema. The form `fetch`-POSTs JSON to it.

**Consequences**: Submissions live in `_plugin_storage`, readable via the plugin
context. The form requires JavaScript (no-JS fallback deferred). An admin UI to
view submissions is still to build.

## 2026-06-24 — Render from CMS with a seed-file fallback

**Context**: EmDash's runtime auto-seed applies the schema but not the seed
_content_, so a fresh database renders an empty page; the `emdash seed` CLI targets
a `data.db` file, not the Worker's D1.

**Decision**: `index.astro` renders the published CMS `home` page when it exists,
else falls back to the home blocks in `seed/seed.json` (the single source of truth);
a `data-content-source` attribute reports which is active. The editable Home page is
bootstrapped into the CMS at runtime by the `ezpz` plugin's idempotent `ensure-home`
route (`ctx.content.create`), then published in the admin.

**Consequences**: The page always renders correctly. To make it CMS-managed, run the
one-time `POST /_emdash/api/plugins/ezpz/ensure-home` and publish the Home page in
admin. `ctx.content.create` only produces a draft (no slug/status control), so the
publish step is required to go live; the `better-sqlite3`-dependent `emdash seed` CLI
is deliberately avoided.
