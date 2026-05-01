# Workshop

Bun + Turborepo monorepo for Cloudflare Workers and shared packages.

## Setup

```bash
# Install dependencies
bun install
```

Requires [Bun](https://bun.sh/) v1.3.10+.

## Project Structure

```
workshop/
├── packages/
│   ├── @discord/             # Discord integrations
│   │   └── listener/
│   ├── @vlr-gg/               # VALORANT esports libraries
│   │   ├── database/
│   │   ├── parser/
│   │   ├── vlr-client/
│   │   └── workflows/
│   └── @workers/             # Worker utilities
│       └── utils/
└── workers/
    ├── foundation/           # Foundation worker
    ├── site/                 # Site worker
    └── valor/                # Valor worker
```

## Commands

| Command              | Description                                   |
| -------------------- | --------------------------------------------- |
| `bun run build`      | Build all packages via Turborepo              |
| `bun run cf-typegen` | Generate Cloudflare Worker type definitions   |
| `bun run check`      | Run format check (oxfmt) + lint (oxlint)      |
| `bun run deploy`     | Deploy workers (runs build + typecheck first) |
| `bun run dev`        | Run dev servers for all packages              |
| `bun run format`     | Auto-format with oxfmt                        |
| `bun run lint`       | Auto-fix lint issues with oxlint              |
| `bun run test`       | Run tests with Vitest                         |
| `bun run typecheck`  | TypeScript type checking across all packages  |

## Toolchain

- **Package manager** — [Bun](https://bun.sh/)
- **Monorepo** — [Turborepo](https://turbo.build/)
- **Language** — [TypeScript](https://www.typescriptlang.org/) (strict mode)
- **Formatter** — [oxfmt](https://oxc.rs/)
- **Linter** — [oxlint](https://oxc.rs/)
- **Build (libraries)** — [tsdown](https://tsdown.dev/)
- **Test runner** — [Vitest](https://vitest.dev/) (Workers tests run in Miniflare via `@cloudflare/vitest-pool-workers`)
- **Workers** — [Wrangler](https://developers.cloudflare.com/workers/wrangler/)

## Environment

Each worker has its own `.env` / `.dev.vars` file for local secrets. `.example` templates are tracked in git — copy and fill in values before running.
