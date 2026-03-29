<img width="1276" alt="Screenshot" src="https://github.com/user-attachments/assets/e12d9be7-36f3-4cc3-85e5-73910bc5449e">

# nuro.dev

Personal portfolio and blog built with [Astro 6](https://astro.build), [Preact](https://preactjs.com), and [TailwindCSS v4](https://tailwindcss.com), deployed as a [Cloudflare Worker](https://developers.cloudflare.com/workers/).

## Setup

```bash
bun install
```

## Commands

| Command              | Action                                                      |
| :------------------- | :---------------------------------------------------------- |
| `bun run dev`        | Start Astro dev server at `localhost:4321`                  |
| `bun run build`      | Build production site to `./dist/`                          |
| `bun run preview`    | Preview the production build locally                        |
| `bun run deploy`     | Deploy to Cloudflare Workers via wrangler                   |
| `bun run check`      | Type-check Astro files                                      |
| `bun run cf-typegen` | Regenerate `worker-configuration.d.ts` from wrangler config |

## Project Structure

```text
src/
├── assets/              # Static assets (avatar, etc.)
├── components/
│   ├── Item/            # List & timeline item components
│   ├── OpenGraph/       # OG image templates (Preact JSX)
│   └── Widgets/         # Dashboard-style widget components
├── content/
│   ├── events/          # Timeline events (JSON)
│   ├── posts/           # Blog posts (MDX/MD)
│   └── social-links/    # Social link entries (JSON)
├── durable-objects/
│   └── universe.ts      # WebSocket Durable Object for meteor animations
├── hooks/               # Preact hooks (universe, waid)
├── layouts/
├── pages/
│   ├── posts/           # Blog post pages + OG images
│   ├── index.astro      # Homepage
│   ├── 404.astro        # Not found page
│   ├── og.png.ts        # Homepage OG image endpoint
│   ├── rss.xml.ts       # RSS feed
│   └── universe.ts      # WebSocket proxy to Universe DO
├── styles/
├── types/
├── utils/
│   ├── markdown.ts      # Custom rehype/remark plugins
│   └── satori.ts        # OG image generation (JSX -> SVG -> PNG)
└── worker.ts            # Worker entrypoint
```

## Architecture

The site is **statically prerendered** by default. Server-rendered endpoints (like the `/universe` WebSocket proxy) opt out with `export const prerender = false`.

### Universe Durable Object

A WebSocket-based [Durable Object](https://developers.cloudflare.com/durable-objects/) that broadcasts synchronized "meteor wave" animations to all connected clients:

1. Client connects via the `useUniverse` hook, which hits the `/universe` API route
2. The route proxies the WebSocket connection to the `Universe` Durable Object
3. The DO sends an initial `Hello` message with wave data and heartbeat interval
4. An alarm fires every 8 seconds to broadcast new meteor waves to all connections

### OG Image Generation

Dynamic Open Graph images are generated at build time using [satori](https://github.com/vercel/satori) (JSX to SVG) and [@resvg/resvg-js](https://github.com/nicolo-ribaudo/resvg-js) (SVG to PNG). Templates are Preact components in `src/components/OpenGraph/`.

### Content Collections

Astro [content collections](https://docs.astro.build/en/guides/content-collections/) with glob loaders, defined in `src/content.config.ts`:

- **events** — life/career timeline entries
- **posts** — blog posts with frontmatter (publishedAt, description, icon, draft, archived)
- **socialLinks** — external profile links

## License

[MIT](LICENSE)
