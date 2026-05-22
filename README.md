# Workshop

pnpm + Turborepo monorepo for Cloudflare Workers and shared TypeScript/Rust packages.

## Setup

```bash
# Install dependencies
pnpm install
```

Requires [pnpm](https://pnpm.io/) 10+ and Node `^24`. The pinned pnpm version is provisioned automatically by [Corepack](https://nodejs.org/api/corepack.html) (`corepack enable`).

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
    ├── foundation/           # Foundation worker
    ├── ios-app-landing/      # iOS app landing page
    ├── pds/                  # AT Proto PDS
    ├── pod/                  # Pod worker
    ├── site/                 # Site worker
    └── valor/                # Valor worker
```

## Commands

| Command                  | Description                                                                       |
| ------------------------ | --------------------------------------------------------------------------------- |
| `pnpm build`             | Build all packages via Turborepo                                                  |
| `pnpm build:<worker>`    | Build a specific worker (`foundation`, `ios-app-landing`, `pds`, `site`, `valor`) |
| `pnpm build:rust`        | Build Rust crates                                                                 |
| `pnpm cf-typegen`        | Generate Cloudflare Worker type definitions                                       |
| `pnpm check`             | Format check (oxfmt) + lint (oxlint)                                              |
| `pnpm deploy:<worker>`   | Deploy a specific worker via Wrangler                                             |
| `pnpm dev`               | Run dev servers for all packages                                                  |
| `pnpm format`            | Auto-format with oxfmt                                                            |
| `pnpm lint`              | Auto-fix lint issues with oxlint                                                  |
| `pnpm test`              | Run tests with Vitest                                                             |
| `pnpm test:rust`         | Run Rust crate tests                                                              |
| `pnpm typecheck`         | TypeScript type checking across all packages                                      |
| `pnpm versions:<worker>` | Upload a new Wrangler version for a worker without deploying                      |

## Toolchain

- **Package manager** — [pnpm](https://pnpm.io/)
- **Monorepo** — [Turborepo](https://turbo.build/)
- **Languages** — [TypeScript](https://www.typescriptlang.org/) (strict mode), Rust
- **Formatter** — [oxfmt](https://oxc.rs/)
- **Linter** — [oxlint](https://oxc.rs/)
- **Build (libraries)** — [tsdown](https://tsdown.dev/)
- **Test runner** — [Vitest](https://vitest.dev/) (Workers tests run in Miniflare via `@cloudflare/vitest-pool-workers`)
- **Workers** — [Wrangler](https://developers.cloudflare.com/workers/wrangler/)

## Environment

Each worker has its own `.env` / `.dev.vars` file for local secrets. `.example` templates are tracked in git — copy and fill in values before running.
