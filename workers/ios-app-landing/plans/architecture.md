# Architecture

## Rendering model

- `output: 'static'` — every page prerenders to HTML at build time.
- The Cloudflare adapter wraps the prerendered output as a Worker with the
  static assets binding doing the heavy lifting. No SSR endpoints today.
- `prerenderEnvironment: 'node'` so prerender runs in Node (not the workerd
  runtime) — keeps the build hermetic and matches `workers/site`.

## Entry point

`wrangler.jsonc` points `main` directly at
`@astrojs/cloudflare/entrypoints/server`. There's no custom `worker.ts`
wrapper — nothing to wrap (no DO re-exports, no scheduled handler, no
queue consumer). If you add bindings that need re-exports (e.g.
Durable Objects), introduce a `src/worker.ts` shim and switch `main`
back to it.

## Bindings

None. `wrangler.jsonc` declares no `durable_objects`, `kv_namespaces`,
`r2_buckets`, `d1_databases`, `secrets`, or `vars`.

## Routing

- No `route` in `wrangler.jsonc`. The worker deploys to its
  `*.workers.dev` URL by default. Add a `route` block (custom domain or
  pattern) when wiring this template to a real product domain.
- `preview_urls: true` enables versioned preview URLs for staging review.

## Pages

| Path      | File                    | Notes                             |
| --------- | ----------------------- | --------------------------------- |
| `/`       | `src/pages/index.astro` | Hero + header                     |
| `/about/` | `src/pages/about.astro` | Stub copy — replace before launch |
| `/404`    | `src/pages/404.astro`   | Static 404                        |

## Frontend stack

- Astro 6 with `experimental.rustCompiler` for fast `.astro` compilation.
- TailwindCSS v4 via the official `@tailwindcss/vite` plugin. CSS entry
  is `src/styles/global.css` (imported once from `Document.astro`).
- Lightning CSS as the Vite CSS transformer.
- `~/* → ./src/*` path alias (configured in both `tsconfig.json` and
  `vitest.config.ts`).
- Self-hosted **Inter** (sans) and **Newsreader** (serif) via Astro's
  Font API (`fontProviders.fontsource()` in `astro.config.ts`),
  injected through `<Font>` in `Document.astro`. CSS variables
  `--font-inter` / `--font-newsreader` fed into `--font-sans` /
  `--font-serif` theme tokens with system-stack fallbacks.

## Theming

- Semantic colour tokens declared in `@theme inline` in `global.css`:
  `--color-bg`, `--color-fg`, `--color-fg-muted`, `--color-fg-subtle`,
  `--color-cta-hover`. Each token's value is a `light-dark(LIGHT, DARK)`
  expression where both sides reference Tailwind's `--color-neutral-*`
  palette.
- **Dark mode** is fully runtime-evaluated. `html { color-scheme: light dark }`
  on the document root tells the browser which side of every `light-dark()`
  pair to pick based on `prefers-color-scheme`. Lightning CSS auto-polyfills
  the function for older targets via paired `--lightningcss-light` /
  `--lightningcss-dark` helper variables in a `prefers-color-scheme: dark`
  media query, so the same approach works back to evergreen browsers.
- The `light-dark()` route is required because `@theme inline` bakes the
  resolved value of each token directly into Tailwind utility CSS at build
  time — a plain `:root { --color-fg: …; }` override under a dark-mode
  media query would never reach `text-fg`, `bg-fg`, etc.
- Components must consume colour through tokens (`bg-fg`, `text-bg`,
  `text-fg-subtle`, `hover:bg-cta-hover`, …). Literal `bg-black` /
  `text-white` would not flip and are avoided.

## Components

- `src/layouts/Document.astro` — `<html>` shell, head metadata, favicon
  links, OG tags, imports `global.css`, registers the two `<Font>`
  variables.
- `src/components/Header.astro` — top nav: inlined `logo.svg` (uses
  `currentColor`) + "Your App" wordmark on the left, an `About` text
  link + an inline-SVG Bluesky icon link on the right.
- `src/components/Hero.astro` — two-column hero. Headline (with the
  `hero-text-clip` silhouette text-fill at md+), subtitle, a single
  pill CTA ("Download Now" — `#` placeholder out of the box, with an
  inline Apple-logo SVG using `fill='currentColor'`), and the bundled
  `phone-mockup.png` rendered through Astro's `<Picture />` component
  (`from 'astro:assets'`) which emits AVIF + WebP + PNG variants at
  five widths (480 / 800 / 1200 / 1600 / 1956) and a `sizes` hint of
  `(max-width: 48rem) 105vw, 90vw`. Mobile positions the mockup
  `absolute bottom-0 -left-[12vw] w-[105vw]` so the phone lands at
  viewport centre; md+ switches to
  `fixed right-[20vw] bottom-[-5vh] h-screen w-auto`, anchoring the
  bottom-right viewport corner so the silhouette text-clip can use
  the same fixed coordinates as the mask.

## Bundled assets (`src/assets/`)

Imported as ESM, processed by Astro's asset pipeline, fingerprinted
into `_astro/`.

- `phone-mockup.png` (1956×1822, ~1.0 MB before transcoding) —
  hand-holding-iPhone hero image, sourced as a free preview render
  for the iPhone 15 Pro hand mockup from
  [Mockuuups Studio](https://mockuuups.studio). Bring your own
  background-removed PNG (the upstream preview ships with a
  checkerboard pattern baked in; manual masking yields cleaner alpha
  edges than an automated flood-fill on the checker), then trim to
  the subject's alpha bounding box:

    ```bash
    magick input.png -trim +repage src/assets/phone-mockup.png
    ```

    The trimmed aspect (~1.07) is what the `hero-text-clip` positioning
    was originally tuned against, so refreshing the asset doesn't need
    any CSS retuning. At runtime the Cloudflare adapter's
    `cloudflare-binding` image service handles AVIF/WebP transcoding at
    the edge — locally the passthrough service serves the source PNG.
    Treat the bundled file as a placeholder: a free Mockuuups preview
    is fine for staging / development, but commercial deployments need
    a properly licensed render.

## Public assets (`public/`)

Served as-is at the static-asset root. Seed content — replace when
adapting the template to a real product.

- `phone-mockup-mask.png` (~16 KB) — white-on-transparent silhouette of
  the hero mockup. The `hero-text-clip` utility paints it as a
  viewport-fixed `background-image` over a `var(--color-fg)`
  `background-color`, then clips the composite to the headline text
  shape. Where the mask is opaque, the white pixel fills the character;
  where it's transparent, the theme-aware `--color-fg` shows through.
  The clip follows the hand+phone silhouette pixel-for-pixel — no
  straight cutoff line, no dependency on viewport position. Lives in
  `public/` rather than `src/assets/` because CSS `background-image:
url(/…)` references resolve against the static-asset root, not the
  Astro asset pipeline. Regenerate after swapping the mockup:
  `magick src/assets/phone-mockup.png -fill white -colorize 100 public/phone-mockup-mask.png`.
- `logo.svg` — monochrome `currentColor` mark. Used in two places:
    1. **Inlined** into `Header.astro` so it picks up the `text-fg`
       cascade and flips with the page colour scheme.
    2. **Loaded** as the SVG favicon (`<link rel='icon' type='image/svg+xml' href='/logo.svg'>`).
       Standalone-loaded SVGs don't get the document's CSS, so the file
       embeds its own `<style>` block:
       `svg { color: #000 } @media (prefers-color-scheme: dark) { svg { color: #fff } }`.
       Combined with `fill='currentColor'` on the paths, this gives a
       black favicon in light mode and white in dark mode (matches the
       OS-driven theme on the page).
       When swapping the logo, keep both copies in sync — the inline header
       paths must match `logo.svg` (and the rasterised favicons need to be
       regenerated from the new file).
- `favicon-16.png`, `favicon-32.png`, `favicon-180.png` — PNG favicon
  set rasterised from `logo.svg` for browsers without SVG-favicon
  support and for the iOS apple-touch-icon. Regenerate after swapping
  `logo.svg`:
  `magick -background none -density 1024 logo.svg -resize NxN favicon-N.png`.
- `_headers` — security headers + immutable cache for `/_astro/*`.
- `.assetsignore` — keeps `_worker.js` and `_routes.json` out of static
  assets (Cloudflare adapter convention).
