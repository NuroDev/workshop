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

- [Architecture](./docs/ARCHITECTURE.md) explains how the repository fits together.
- [Conventions](./docs/CONVENTIONS.md) explains how code is written here and what the checks enforce.
- [Testing](./docs/TESTING.md) explains how tests are organized and run.
- [Development](./docs/DEVELOPMENT.md) has the steps for common changes.

## Releasing

`@nurodev/durable-discord-presence`, `@nurodev/workers-utils`, and `@nurodev/workspace` are the published packages, and they share one version. `pnpm release` runs [bumpp](https://github.com/antfu-collective/bumpp), which prompts for the next version, then commits, tags `v<version>`, and pushes. The tag triggers `.github/workflows/release.yml`, which publishes all three to npm through [trusted publishing](https://docs.npmjs.com/trusted-publishers).
