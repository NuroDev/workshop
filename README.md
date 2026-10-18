# Workshop

pnpm + Vite+ monorepo for Cloudflare Workers and shared TypeScript/Rust packages.

## Setup

```bash
# Install dependencies
pnpm install
```

Requires [pnpm](https://pnpm.io/) 12+ and Node `^24.11.0`. The pinned pnpm version is provisioned automatically by [Corepack](https://nodejs.org/api/corepack.html) (`corepack enable`).

Agent skills are checked into `.agents/skills/` and ready to use after cloning. Use [`npx skills`](https://github.com/vercel-labs/skills) to add skills, or `pnpm skills:update` to update them as needed. Commit the skill files together with `skills-lock.json`. See [agent configuration](./TOOLCHAIN.md#agent-configuration) for the installed skills.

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
    ├── pds/                  # AT Proto PDS
    ├── pod/                  # Pod worker
    ├── site/                 # Site worker
    └── valor/                # Valor worker
```

## Commands

| Command                | Description                                                    |
| ---------------------- | -------------------------------------------------------------- |
| `pnpm build`           | Build all packages via Vite+ tasks                             |
| `pnpm build:<worker>`  | Build a specific worker (`foundation`, `pds`, `site`, `valor`) |
| `pnpm build:rust`      | Build Rust crates                                              |
| `pnpm cf-typegen`      | Generate Cloudflare Worker type definitions                    |
| `pnpm check`           | Vite+ format check + lint                                      |
| `pnpm deploy:<worker>` | Deploy a specific worker via cf CLI                            |
| `pnpm dev`             | Run dev servers for all packages                               |
| `pnpm format`          | Auto-format with Vite+                                         |
| `pnpm lint`            | Auto-fix lint issues with Vite+                                |
| `pnpm test`            | Run all JavaScript tests with Vite+                            |
| `pnpm test:rust`       | Run Rust crate tests                                           |
| `pnpm typecheck`       | TypeScript type checking across all packages                   |

Tasks live in each workspace's `vite.config.ts` under `run.tasks`. Existing pnpm scripts delegate to these tasks. Run them directly with `pnpm exec vp run @workers/valor#task:build` or `pnpm exec vp run -r task:build`. Builds run up to ten tasks concurrently, respect dependency order, and cache their outputs. Run `pnpm build` before tests so workspace dependency bundles are available; test tasks remain decoupled from builds. Mocked library test tasks cache their results; the full suite, development, deployment, and type generation remain uncached. Cargo uses its own incremental cache. Astro tasks keep the Astro CLI.

## Toolchain

- **Package manager**: [pnpm](https://pnpm.io/)
- **Toolchain and tasks**: [Vite+](https://viteplus.dev/) 1.0.0
- **Languages**: [TypeScript](https://www.typescriptlang.org/) (strict mode), Rust
- **Formatter**: Vite+ Format (Oxfmt)
- **Linter**: Vite+ Lint (Oxlint)
- **Build (libraries)**: Vite+ Pack (tsdown)
- **Test runner**: Vite+ Test (Vitest), with Worker tests in Miniflare via `@cloudflare/vitest-plugin`
- **Workers**: [Cloudflare CLI](https://developers.cloudflare.com/cf/) for deployment, [Vite+ with the Cloudflare plugin](https://developers.cloudflare.com/workers/vite-plugin/) for bundling

## Environment

Each worker has its own `.env` / `.dev.vars` file for local secrets. `.example` templates are tracked in git: copy and fill in values before running.
