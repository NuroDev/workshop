<img width="1276" alt="Screenshot" src="https://github.com/user-attachments/assets/e12d9be7-36f3-4cc3-85e5-73910bc5449e">

# nuro.dev

Personal portfolio and blog built with [Astro](https://astro.build), [Preact](https://preactjs.com), and [TailwindCSS v4](https://tailwindcss.com), deployed as a [Cloudflare Worker](https://developers.cloudflare.com/workers/).

## Setup

```bash
pnpm install
```

The `Dora` Durable Object needs a Discord bot token. Put `DORA_DISCORD_BOT_TOKEN` in a local `.dev.vars` or `.env` for development, and set it with `cf workers secrets update DORA_DISCORD_BOT_TOKEN` for production.

## Commands

| Command           | Action                                                   |
| :---------------- | :------------------------------------------------------- |
| `pnpm dev`        | Start Astro dev server at `localhost:4321`               |
| `pnpm build`      | Build the production site into `.cloudflare/output/`     |
| `pnpm preview`    | Preview the production build locally                     |
| `pnpm deploy`     | Deploy to Cloudflare Workers via cf CLI                  |
| `pnpm test`       | Run the Node unit tests                                  |
| `pnpm typecheck`  | Type-check Astro files                                   |
| `pnpm cf-typegen` | Regenerate `.cloudflare/types/index.d.ts` from cf config |

## Project structure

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
│   ├── dora.do.ts       # Discord presence Durable Object
│   └── universe.do.ts   # WebSocket Durable Object for meteor animations
├── hooks/               # Preact hooks (Dora presence, universe)
├── layouts/
├── pages/
│   ├── posts/           # Blog post pages + OG images
│   ├── index.astro      # Homepage
│   ├── 404.astro        # Not found page
│   ├── og.png.ts        # Homepage OG image endpoint
│   ├── presence.ts      # WebSocket proxy to Dora DO
│   ├── rss.xml.ts       # RSS feed
│   ├── site.webmanifest.ts # Web app manifest
│   └── universe.ts      # WebSocket proxy to Universe DO
├── styles/
├── types/
├── utils/
│   └── markdown.ts      # Custom rehype/remark plugins
└── worker.ts            # Worker entrypoint
```

## Architecture

The site is statically prerendered by default. Server-rendered endpoints (like the `/presence` and `/universe` WebSocket proxies) opt out with `export const prerender = false`.

### Dora Durable Object

`Dora` extends `DoraListener` from [`@discord/listener`](../../packages/@discord/listener/README.md). It holds a Discord Gateway connection with the bot token and streams presence updates to clients that connect to `/presence` through the `useDora` hook.

### Universe Durable Object

A WebSocket-based [Durable Object](https://developers.cloudflare.com/durable-objects/) that broadcasts synchronized "meteor wave" animations to all connected clients:

1. Client connects via the `useUniverse` hook, which hits the `/universe` API route
2. The route proxies the WebSocket connection to the `Universe` Durable Object
3. The Durable Object sends an initial `Hello` message with wave data and heartbeat interval
4. An alarm fires every 8 seconds to broadcast new meteor waves to all connections

### OG image generation

Dynamic Open Graph images are generated at build time using [@cf-wasm/og](https://github.com/fineshopdesign/cf-wasm/tree/main/packages/og) (JSX to PNG, powered by satori and resvg WASM). Templates are Preact components in `src/components/OpenGraph/`.

### Content collections

Astro [content collections](https://docs.astro.build/en/guides/content-collections/) with glob loaders, defined in `src/content.config.ts`:

- **events**: life/career timeline entries
- **posts**: blog posts with frontmatter (publishedAt, description, icon, draft, archived)
- **socialLinks**: external profile links

## License

[MIT](LICENSE)
