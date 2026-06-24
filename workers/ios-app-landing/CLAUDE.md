# CLAUDE.md

Guidance for Claude Code working in `workers/ios-app-landing`.

## Summary

Generic marketing landing page template for an iOS app. Astro 7 (static output) + TailwindCSS v4 + self-hosted Inter / Newsreader fonts, deployed as a Cloudflare Worker via the Astro Cloudflare adapter. Three prerendered pages (`/`, `/about`, `/404`); no Durable Objects, secrets, or vars. Adopters swap the headline, CTA href, hero mockup, logo, and the rasterised favicon set before launch.

> **Asset licensing**: the bundled `phone-mockup.png` is a Mockuuups Studio render shipped under their non-commercial licence (per the embedded XMP metadata). Any commercial deployment must replace it — source your own from <https://mockuuups.studio> (with a paid licence) or another mockup provider before going live.

## Critical rules

- **No `src/worker.ts`.** `wrangler.jsonc`'s `main` points directly at `@astrojs/cloudflare/entrypoints/server`. If you ever need to re-export Durable Objects (or attach a scheduled / queue handler), reintroduce a `src/worker.ts` shim and switch `main` back to it.
- **Tests run in Node, not the Workers pool.** Astro's adapter injects build-time virtual imports that `@cloudflare/vitest-pool-workers` cannot resolve. Coverage is scoped to `src/utils/**/*.ts`.
- **Path alias**: `~/` → `./src/`.
- **Colour tokens only.** Use semantic tokens (`bg-fg`, `text-bg`, `text-fg-subtle`, `hover:bg-cta-hover`, …). Tokens are wrapped in `light-dark()` in `@theme inline`, which is what makes the system-driven dark mode actually work — literal `bg-black` / `text-white` won't flip and are avoided.
- **Hero silhouette text-clip** uses `phone-mockup-mask.png` as a viewport-fixed `background-image` clipped to the headline text shape. If you replace `phone-mockup.png`, regenerate the mask: `magick phone-mockup.png -fill white -colorize 100 phone-mockup-mask.png`.
- **No JSX framework.** Pages and components are plain `.astro`. If adding interactivity, prefer Preact (matches `workers/site`) and update `tsconfig.json` with `jsxImportSource`.
- Formatting (`oxfmt`) and linting (`oxlint`) run from the monorepo root.

## Commands

| Command           | Description                                                 |
| ----------------- | ----------------------------------------------------------- |
| `pnpm build`      | Build production site to `./dist/`                          |
| `pnpm cf-typegen` | Regenerate `worker-configuration.d.ts` from wrangler config |
| `pnpm check`      | Type-check via `astro check`                                |
| `pnpm deploy`     | Deploy to Cloudflare Workers via wrangler                   |
| `pnpm dev`        | Start Astro dev server (localhost:4321)                     |
| `pnpm preview`    | Preview the built site locally                              |
| `pnpm test`       | Run vitest once                                             |
| `pnpm test:watch` | Run vitest in watch mode                                    |

### Background dev server (for agents)

Astro 7 ships a managed background dev server, built for AI agents that can't hold a long-running foreground process. Astro auto-detects when it's running inside an agent and enables this automatically, so usually **no flag is needed** — `pnpm dev` already backgrounds itself in agent workflows. To force it explicitly, append `--background`:

| Command                 | Description                                          |
| ----------------------- | ---------------------------------------------------- |
| `pnpm dev --background` | Start the dev server as a managed background process |
| `pnpm astro dev status` | Print server status, pid, and uptime                 |
| `pnpm astro dev logs`   | Read the background server's log output              |
| `pnpm astro dev stop`   | Stop the background server                           |

Starting blocks until the server is ready, then prints its URL and pid. Operations are idempotent: a lockfile prevents duplicate instances (a second start returns the existing pid), and `stop` when nothing is running succeeds silently. Each running server also exposes a `/_astro/status` health endpoint.

## Plans

- [Architecture](./plans/architecture.md) — rendering model, entrypoint, page list, frontend stack, theming, components, asset inventory.
- [Roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions.
- [Testing](./plans/testing.md) — Vitest in Node, why the Workers pool is avoided, coverage scope.
- [Decisions](./plans/decisions.md) — log of architectural choices.
