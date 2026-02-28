# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Project Overview

This is a personal portfolio website built with Astro 5, using Preact for interactive components, deployed to Cloudflare Pages. The site features a custom Discord presence integration via Waid (a Lanyard replacement) and generates dynamic OG images using Satori.

**Tech Stack:**

- Framework: Astro 5 (static site generation)
- UI Framework: Preact (for interactive components)
- Styling: Tailwind CSS 4 (via Vite plugin)
- Content: MDX with Content Collections
- Deployment: Cloudflare Pages (via Wrangler)
- Package Manager: Bun 1.3.5
- Code Quality: Oxc (Oxlint for linting, Oxfmt for formatting)

## Development Commands

All commands use Bun as the package manager:

```bash
# Install dependencies
bun install

# Development server (localhost:4321)
bun run dev

# Build for production
bun run build

# Preview production build locally
bun run preview

# Type checking & linting
bun run check              # Run Astro, Oxlint, and Oxfmt checks
bun run check:astro        # Astro type checking only
bun run check:lint         # Oxlint linting only
bun run check:fmt          # Oxfmt format check only

# Code formatting & linting
bun run format             # Format with Oxfmt
bun run lint               # Lint and auto-fix with Oxlint

# Cloudflare deployment
bun run deploy             # Deploy to Cloudflare Pages
bun run cf-typegen         # Generate Cloudflare Worker types
```

## Code Architecture

### Content Collections

The site uses Astro Content Collections with three collections defined in `src/content/config.ts`:

1. **posts** - Blog posts written in MDX
    - Schema: `publishedAt`, `lastModifiedAt`, `title`, `description`, `icon`, `draft`, `archived`
    - Located in `src/content/posts/`

2. **events** - Timeline events (data-only)
    - Schema: `date`, `title`, `icon`, `url`, `hidden`
    - Located in `src/content/events/`

3. **socialLinks** - Social media links (data-only)
    - Schema: `name`, `icon`, `url`
    - Located in `src/content/socialLinks/`

### Component Architecture

**Widgets Pattern:**

- The site uses a widget-based architecture for the homepage sections
- Widgets are located in `src/components/Widgets/`
- Available widgets: `Timeline.astro`, `List.astro`, `Music.tsx`, `Building.tsx`

**Component Types:**

- `.astro` files: Static components and pages
- `.tsx` files: Interactive Preact components
- Mix of both depending on interactivity needs

### Waid Integration (Discord Presence)

The site replaced Lanyard with a custom Waid integration for Discord presence:

- **Hook:** `src/hooks/waid.ts` - `useWaid()` hook for WebSocket connection
- **Types:** `src/types/waid.ts` - TypeScript types for Waid protocol
- **Utils:** `src/utils/waid.ts` - Listener opcodes and payload types
- **Default URL:** `wss://waid.nuro.dev/socket`
- **User ID:** Stored in `src/constants.ts` as `DISCORD_ACCOUNT_ID`

The `useWaid` hook provides:

- WebSocket connection management with reconnection logic
- Heartbeat mechanism for keeping connection alive
- Lifecycle hooks: `beforeConnect`, `afterConnect`, `beforeDisconnect`, `afterDisconnect`
- Connection status tracking: `connecting`, `connected`, `disconnected`, `error`

### Markdown Processing

MDX and Markdown files are processed with custom plugins defined in `src/utils/markdown.ts`:

**Rehype Plugins (in order):**

1. `rehype-slug` - Adds IDs to headings
2. `rehype-autolink-headings` - Adds anchor links to headings
3. `rehype-pretty-code` - Syntax highlighting (github-light/github-dark themes)
4. `rehype-accessible-emojis` - Adds aria labels to emojis
5. `rehype-external-links` - Opens external links in new tabs

**Remark Plugins:**

1. Custom plugin to inject `lastModified` frontmatter from file stats

Syntax highlighting is handled by `rehype-pretty-code`, NOT Astro's built-in syntax highlighter.

### OG Image Generation

Dynamic Open Graph images are generated using Satori + Resvg:

- **Utility:** `src/utils/satori.ts` - `ImageResponse()` function
- **Components:** `src/components/OpenGraph/` - JSX components for OG images
- **Endpoints:** `src/pages/og.png.ts` and `src/pages/posts/[slug]/og.png.ts`

The `ImageResponse()` function is a custom implementation of Vercel's `@vercel/og` adapted for Astro + Cloudflare. It:

1. Renders Preact/JSX to SVG using Satori
2. Converts SVG to PNG using Resvg
3. Returns a Response with proper caching headers

**Important:** Resvg is excluded from Vite optimization (`vite.optimizeDeps.exclude` and `vite.ssr.external`) due to compatibility issues.

### Build Configuration

**Astro Config (`astro.config.ts`):**

- Adapter: `@astrojs/cloudflare` with passthrough image service
- Output: `static` (SSG mode)
- Build concurrency: 4 (custom setting)
- Allowed dev hosts: `astro.dev.local`
- Site URL detection: Uses `CF_PAGES_URL` for preview deployments, falls back to `SITE_URL` constant

**Cloudflare Pages (`wrangler.jsonc`):**

- Domain: `nuro.dev`
- Compatibility flags: `nodejs_compat`
- Observability enabled (logs + traces)

### Oxc Configuration

Code quality is enforced via Oxlint (linting) and Oxfmt (formatting):

**Formatting (`.oxfmtrc.jsonc`):**

- Indent: Tabs (width: 4)
- Print width: 90 characters
- Quotes: Single quotes for JS/TS/JSX
- Semicolons: Always
- Bracket same line, single attribute per line
- Import sorting and Tailwind class sorting enabled

**Linting (`.oxlintrc.json`):**

- Plugins: `typescript`, `react`, `jsx-a11y`
- Categories: `correctness` (error), `suspicious` (warn)
- Notable rules: `no-inferrable-types`, `no-param-reassign`, `prefer-as-const`, `prefer-enum-initializers`
- `react/no-array-index-key`: OFF

Files excluded: `.astro/**/*`, `dist/**/*`, `worker-configuration.d.ts`

## File Organization

```
src/
├── assets/          # Static assets imported by components
├── components/      # Reusable components (Astro + Preact)
│   ├── Item/       # Individual item components (Timeline, List)
│   ├── OpenGraph/  # OG image components
│   └── Widgets/    # Homepage widget components
├── content/         # Content collections (posts, events, socialLinks)
├── hooks/           # Preact hooks (useWaid)
├── layouts/         # Layout components (Document.astro)
├── pages/           # Astro pages (file-based routing)
│   └── posts/      # Blog post pages
├── styles/          # Global styles
├── types/           # TypeScript type definitions
├── utils/           # Utility functions (markdown, satori, waid, etc.)
└── constants.ts     # Global constants (SITE_TITLE, SITE_URL, etc.)
```

## Important Patterns

1. **RSS Feed:** Auto-generated at `/rss.xml` via `src/pages/rss.xml.ts`
2. **Sitemap:** Auto-generated via `@astrojs/sitemap` integration
3. **Webmanifest:** Generated at `/site.webmanifest` via `src/pages/site.webmanifest.ts`
4. **404 Page:** Custom 404 at `src/pages/404.astro`
5. **Base64 Plugin:** `vite-plugin-base64` used for inlining small assets
6. **Tailwind:** Using Tailwind 4 via `@tailwindcss/vite` plugin (no config file)

## Content Authoring

When creating new blog posts:

1. Add MDX file to `src/content/posts/`
2. Include required frontmatter: `title`, `description`, `publishedAt`
3. Optional fields: `icon` (default: "Newspaper"), `draft`, `archived`, `lastModifiedAt`
4. Icons use Lucide icon names (via `lucide-preact`)
5. The `lastModified` field is auto-populated from file stats

When adding timeline events:

1. Add JSON file to `src/content/events/`
2. Include: `date`, `title`, `icon`
3. Optional: `url`, `hidden`

## Testing & Deployment

- **Type checking:** Always run `bun run check` before committing
- **Build verification:** Run `bun run build` to verify production build
- **Preview:** Use `bun run preview` to test Wrangler locally before deploying
- **Deployment:** `bun run deploy` pushes to Cloudflare Pages at `nuro.dev`
