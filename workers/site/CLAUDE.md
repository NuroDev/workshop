# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Personal portfolio/blog site for nuro.dev, built with Astro 6 + Preact + TailwindCSS v4, deployed as a Cloudflare Worker. The site is primarily static (`output: 'static'`) with select server-rendered endpoints.

## Commands

All commands use **Bun** as the package manager.

| Command               | Description                                                 |
| --------------------- | ----------------------------------------------------------- |
| `bun run build`       | Build production site to `./dist/`                          |
| `bun run cf-typegen`  | Regenerate `worker-configuration.d.ts` from wrangler config |
| `bun run check:astro` | Type-check Astro files                                      |
| `bun run check:fmt`   | Check formatting with oxfmt                                 |
| `bun run check:lint`  | Lint with oxlint                                            |
| `bun run check`       | Run all checks (astro check + oxlint + oxfmt)               |
| `bun run deploy`      | Deploy to Cloudflare Workers via wrangler                   |
| `bun run dev`         | Start Astro dev server (localhost:4321)                     |
| `bun run format`      | Auto-format with oxfmt                                      |
| `bun run lint`        | Auto-fix lint issues with oxlint                            |

## Architecture

### Rendering Model

- **Static output** by default — most pages are prerendered at build time.
- Server-rendered endpoints use `export const prerender = false` (e.g., `src/pages/universe.ts`).
- The worker entrypoint (`src/worker.ts`) delegates to the Astro Cloudflare adapter handler and re-exports the `Universe` and `Dora` Durable Object classes.

### Durable Object: Universe

A WebSocket-based Durable Object (`src/durable-objects/universe.ts`) that broadcasts "meteor wave" animations to all connected clients. The flow:

1. Client connects via `useUniverse` hook → hits `/universe` API route → proxied to `Universe` DO
2. DO accepts WebSocket, sends `Hello` with initial wave + heartbeat interval
3. DO alarm fires every 8s to broadcast new meteor waves to all connections
4. Client hook (`src/hooks/use-universe.ts`) manages reconnection (3 retries) and auto-removes expired meteors

### Durable Object: Dora

Discord presence integration via the `@nurodev/dora` package. The `Dora` Durable Object (`src/durable-objects/dora.ts`) extends `DoraListener` and uses the `DORA_DISCORD_BOT_TOKEN` env var. The `useDora` hook (`src/hooks/dora.ts`) connects to the `/presence` endpoint via WebSocket to stream real-time Discord presence data for widget components.

### Content Collections

Defined in `src/content.config.ts` using Astro's glob loader:

- **events** — JSON files in `src/content/events/` (timeline events with date, icon, title)
- **posts** — MDX/MD files in `src/content/posts/` (blog posts with frontmatter: publishedAt, description, icon, draft, archived)
- **socialLinks** — JSON files in `src/content/social-links/`

### OG Image Generation

`src/utils/satori.ts` provides an `ImageResponse` helper (similar to `@vercel/og`) that renders Preact JSX → SVG (via satori) → PNG (via resvg). Used by `src/pages/og.png.ts` and `src/pages/posts/[...slug]/og.png.ts`. Loads fonts from Astro's built-in font system.

### Key Conventions

- **Import alias**: `~/` maps to `./src/` (configured in tsconfig.json)
- **JSX runtime**: Preact (`jsxImportSource: "preact"`)
- **TypeScript**: extends `astro/tsconfigs/strictest` with `@total-typescript/ts-reset`
- **Custom Vite plugin**: `base64()` in `astro.config.ts` — import any file with `?base64` suffix to get a data URI
- **Markdown**: Custom rehype/remark plugins configured in `src/utils/markdown.ts` (uses `rehype-pretty-code` instead of Astro's built-in syntax highlighting)
- **Dev server**: allows host `astro.dev.local`
