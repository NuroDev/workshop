# Workshop

pnpm + Vite+ monorepo for Cloudflare Workers and shared TypeScript packages.

## Setup

Use the Node.js version in `engines` and the [pnpm](https://pnpm.io/) version in `packageManager`, both in the root `package.json`. If you use [Corepack](https://github.com/nodejs/corepack) to select that version, install it separately because Node.js 26 doesn't bundle it.

```bash
pnpm install
```

## Project Structure

```
workshop/
├── packages/
│   ├── @discord/                # Discord integrations
│   │   └── listener/
│   ├── @result/                 # better-result helpers
│   │   └── fetch/
│   ├── @vlr-gg/                 # VALORANT esports libraries
│   │   ├── parser/
│   │   └── vlr-client/
│   └── @workers/                # Worker utilities
│       └── utils/
└── workers/
    ├── cf-careers-forwarder/    # Cloudflare careers forwarder
    ├── pds/                     # AT Protocol PDS
    ├── site/                    # nuro.dev
    ├── syno-registry/           # Synology package source for Tailscale
    └── valor/                   # VCT match tracker
```

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for what each workspace does.

## Commands

| Command                 | Description                                            |
| ----------------------- | ------------------------------------------------------ |
| `pnpm build`            | Build all packages via Vite+ tasks                     |
| `pnpm build:<worker>`   | Build one Worker (any directory name under `workers/`) |
| `pnpm cf-typegen`       | Generate Cloudflare Worker type definitions            |
| `pnpm check`            | Vite+ format check + lint                              |
| `pnpm deploy:<worker>`  | Deploy one Worker with the cf CLI                      |
| `pnpm dev`              | Build shared packages, then run every dev task         |
| `pnpm format`           | Auto-format with Vite+                                 |
| `pnpm lint`             | Auto-fix lint issues with Vite+                        |
| `pnpm preview:<worker>` | Upload one Worker as a Cloudflare preview with cf      |
| `pnpm test`             | Run all JavaScript tests with Vite+                    |
| `pnpm typecheck`        | TypeScript type checking across all packages           |

Tasks live in each workspace's `vite.config.ts` under `run.tasks`. Existing pnpm scripts delegate to these tasks. Run them directly with `pnpm exec vp run @workers/valor#task:build` or `pnpm exec vp run -r task:build`. Builds run up to ten tasks concurrently, respect dependency order, and cache their outputs. Run `pnpm build` before tests so workspace dependency bundles are available; test tasks remain decoupled from builds. Mocked library test tasks cache their results; the full suite, development, deployment, and type generation remain uncached. Astro tasks keep the Astro CLI.

## Toolchain

- **Package manager**: [pnpm](https://pnpm.io/)
- **Toolchain and tasks**: [Vite+](https://viteplus.dev/) (version in the root catalog in `pnpm-workspace.yaml`)
- **Languages**: [TypeScript](https://www.typescriptlang.org/) (strict mode)
- **Formatter**: Vite+ Format (Oxfmt)
- **Linter**: Vite+ Lint (Oxlint)
- **Build (libraries)**: Vite+ Pack (tsdown)
- **Test runner**: Vite+ Test (Vitest), with Worker tests in Miniflare via `@cloudflare/vitest-plugin`
- **Workers**: [Cloudflare CLI](https://developers.cloudflare.com/cf/) for deployment, [Vite+ with the Cloudflare plugin](https://developers.cloudflare.com/workers/vite-plugin/) for bundling

## Environment

Each Worker reads local secrets from its own `.dev.vars` or `.env` file, both gitignored. Workers that ship a `.env.example` (`cf-careers-forwarder`, `pds`) list the names to fill in; the other Workers document theirs in their README. See [`TOOLCHAIN.md`](./TOOLCHAIN.md#cloudflare-cli-cf).
