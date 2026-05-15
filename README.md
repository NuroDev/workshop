# Workshop

Bun + Turborepo monorepo for Cloudflare Workers and shared TypeScript/Rust packages.

## Setup

```bash
# Install dependencies
bun install
```

Requires [Bun](https://bun.sh/) v1.3.10+.

## Project Structure

```
workshop/
├── crates/                   # Rust crates
│   └── hello/
├── packages/
│   ├── @discord/             # Discord integrations
│   │   └── listener/
│   ├── @result/              # better-result helpers
│   ├── @vlr-gg/              # VALORANT esports libraries
│   │   ├── parser/
│   │   └── vlr-client/
│   └── @workers/             # Worker utilities
│       └── utils/
└── workers/
    ├── brandbear/            # Brand-info extraction API
    ├── foundation/           # Foundation worker
    ├── ios-app-landing/      # iOS app landing page
    ├── pds/                  # AT Proto PDS
    ├── pod/                  # Pod worker
    ├── site/                 # Site worker
    └── valor/                # Valor worker
```

## Commands

| Command                     | Description                                                                                    |
| --------------------------- | ---------------------------------------------------------------------------------------------- |
| `bun run build`             | Build all packages via Turborepo                                                               |
| `bun run build:<worker>`    | Build a specific worker (`brandbear`, `foundation`, `ios-app-landing`, `pds`, `site`, `valor`) |
| `bun run build:rust`        | Build Rust crates                                                                              |
| `bun run cf-typegen`        | Generate Cloudflare Worker type definitions                                                    |
| `bun run check`             | Format check (oxfmt) + lint (oxlint)                                                           |
| `bun run deploy:<worker>`   | Deploy a specific worker via Wrangler                                                          |
| `bun run dev`               | Run dev servers for all packages                                                               |
| `bun run format`            | Auto-format with oxfmt                                                                         |
| `bun run lint`              | Auto-fix lint issues with oxlint                                                               |
| `bun run test`              | Run tests with Vitest                                                                          |
| `bun run test:rust`         | Run Rust crate tests                                                                           |
| `bun run typecheck`         | TypeScript type checking across all packages                                                   |
| `bun run versions:<worker>` | Upload a new Wrangler version for a worker without deploying                                   |

## Toolchain

- **Package manager** — [Bun](https://bun.sh/)
- **Monorepo** — [Turborepo](https://turbo.build/)
- **Languages** — [TypeScript](https://www.typescriptlang.org/) (strict mode), Rust
- **Formatter** — [oxfmt](https://oxc.rs/)
- **Linter** — [oxlint](https://oxc.rs/)
- **Build (libraries)** — [tsdown](https://tsdown.dev/)
- **Test runner** — [Vitest](https://vitest.dev/) (Workers tests run in Miniflare via `@cloudflare/vitest-pool-workers`)
- **Workers** — [Wrangler](https://developers.cloudflare.com/workers/wrangler/)

## Environment

Each worker has its own `.env` / `.dev.vars` file for local secrets. `.example` templates are tracked in git — copy and fill in values before running.
