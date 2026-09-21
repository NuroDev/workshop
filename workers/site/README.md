<img width="1276" alt="Screenshot" src="https://github.com/user-attachments/assets/e12d9be7-36f3-4cc3-85e5-73910bc5449e">

# nuro.dev

Personal portfolio and blog built with [Astro 6](https://astro.build), [Preact](https://preactjs.com), and [TailwindCSS v4](https://tailwindcss.com), deployed as a [Cloudflare Worker](https://developers.cloudflare.com/workers/).

## Setup

```bash
pnpm install
```

## Commands

| Command           | Action                                                      |
| :---------------- | :---------------------------------------------------------- |
| `pnpm dev`        | Start Astro dev server at `localhost:4321`                  |
| `pnpm build`      | Build production site to `./dist/`                          |
| `pnpm preview`    | Preview the production build locally                        |
| `pnpm deploy`     | Deploy to Cloudflare Workers via wrangler                   |
| `pnpm check`      | Type-check Astro files                                      |
| `pnpm cf-typegen` | Regenerate `worker-configuration.d.ts` from wrangler config |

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
│   └── dora.ts          # Discord presence Durable Object
├── hooks/               # Preact hooks
├── layouts/
├── pages/
│   ├── posts/           # Blog post pages + OG images
│   ├── index.astro      # Homepage
│   ├── 404.astro        # Not found page
│   ├── og.png.ts        # Homepage OG image endpoint
│   ├── rss.xml.ts       # RSS feed
│   └── presence.ts      # Discord presence endpoint
├── styles/
├── types/
├── utils/
│   └── markdown.ts      # Custom rehype/remark plugins
└── worker.ts            # Worker entrypoint
```

## Architecture

The site is **statically prerendered** by default. Server-rendered endpoints opt out with `export const prerender = false`.

### OG Image Generation

Dynamic Open Graph images are generated at build time using [@cf-wasm/og](https://github.com/fineshopdesign/cf-wasm/tree/main/packages/og) (JSX to PNG, powered by satori + resvg WASM). Templates are Preact components in `src/components/OpenGraph/`.

### Content Collections

Astro [content collections](https://docs.astro.build/en/guides/content-collections/) with glob loaders, defined in `src/content.config.ts`:

- **events** — life/career timeline entries
- **posts** — blog posts with frontmatter (publishedAt, description, icon, draft)
- **socialLinks** — external profile links

## License

[MIT](LICENSE)
