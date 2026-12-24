# Workshop

pnpm + [Vite+](https://viteplus.dev/) monorepo for Cloudflare Workers and shared TypeScript packages.

## Setup

Use the Node.js version in `engines` and the [pnpm](https://pnpm.io/) version in `packageManager`, both in the root `package.json`. If you use [Corepack](https://github.com/nodejs/corepack) to select that version, install it separately because Node.js 26 doesn't bundle it.

```bash
pnpm install
```

## Commands

The root `package.json` scripts are the entry points. Each one runs a Vite+ task defined under `run.tasks` in a workspace's `vite.config.ts`.

```bash
pnpm build         # every workspace
pnpm check         # typecheck, format check, lint
pnpm dev           # every dev task
pnpm test          # every test project
pnpm test:coverage # every covered workspace, held to the coverage thresholds
```

## Workspaces

Workspaces live in `packages/*`, `packages/@nurodev/*`, and `workers/*`. Each Worker documents its own setup and secrets in its README.

## Documentation

- [Architecture](./docs/ARCHITECTURE.md) explains the ideas behind the repository that no single file states.
- [Conventions](./docs/CONVENTIONS.md) explains where each check lives, and what no check enforces.

## Releasing

`@nurodev/durable-discord-presence`, `@nurodev/synology-registry`, `@nurodev/workers-utils`, and `@nurodev/workspace` are the published packages, and they share one version. `pnpm release` runs [bumpp](https://github.com/antfu-collective/bumpp), which prompts for the next version, then commits, tags `v<version>`, and pushes. The tag triggers `.github/workflows/release.yml`, which stages all four on npm through [trusted publishing](https://docs.npmjs.com/trusted-publishers).

A [staged](https://docs.npmjs.com/staged-publishing) version is not public until a maintainer approves it with 2FA. When the workflow finishes, run `pnpm stage approve` and select all four, or approve them as one batch on npmjs.com.
