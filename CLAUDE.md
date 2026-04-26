# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Bun + Turborepo monorepo for Cloudflare Workers and shared packages.

## Workspaces

- `packages/*` and `packages/@nurodev/*` — shared libraries (built with `tsdown`)
- `packages/@valor/*` — shared VALORANT esports libraries (built with `tsdown`)
- `workers/*` — Cloudflare Workers (deployed with `wrangler`)

Most workspaces have their own `CLAUDE.md` with architecture details — read those when working in a specific package or worker.

## Commands

All commands use **Bun** as the package manager (`bun run <script>`).

| Command              | Description                                   |
| -------------------- | --------------------------------------------- |
| `bun run build`      | Build all packages via Turborepo              |
| `bun run cf-typegen` | Generate Cloudflare Worker type definitions   |
| `bun run check`      | Run format check (oxfmt) + lint (oxlint)      |
| `bun run deploy`     | Deploy workers (runs build + typecheck first) |
| `bun run dev`        | Run dev servers for all packages              |
| `bun run format`     | Auto-format with oxfmt                        |
| `bun run lint`       | Auto-fix lint issues with oxlint              |
| `bun run test`       | Run tests via Vitest                          |
| `bun run typecheck`  | TypeScript type checking across all packages  |

## Toolchain

- **Package manager**: Bun v1.3.10+
- **Monorepo**: Turborepo v2.9.6
- **TypeScript**: v6.0.2 (strict mode, bundler resolution)
- **Formatter**: oxfmt (tabs, single quotes, trailing commas, 90 char width)
- **Linter**: oxlint (plugins: import, jsx-a11y, react, typescript, unicorn)
- **Build (libraries)**: tsdown
- **Workers**: wrangler v4.81.1

## Testing

- **Runner**: Vitest
- **Workers**: Tests run in Miniflare via `@cloudflare/vitest-pool-workers` (Workers runtime, not Node)
- **Packages**: Tests run in Node via Vitest
- **HTTP mocking**: MSW for external API mocking
- **Coverage**: `@vitest/coverage-v8`

## Path Aliases

Workspaces use `~/` → `./src/` as a path alias (configured per-workspace in `tsconfig.json`).

## Environment

Each worker has its own `.env` / `.dev.vars` file for local secrets. `.example` templates are tracked in git — copy and fill in values before running.

## Dependency Catalog

Shared dependency versions are pinned in the root `package.json` catalog:
`@cloudflare/vitest-pool-workers`, `@cloudflare/workers-types`, `@hono/zod-openapi`, `@tailwindcss/vite`, `@types/node`, `@vitest/coverage-v8`, `better-result`, `bumpp`, `drizzle-kit`, `drizzle-orm`, `hono`, `msw`, `tailwindcss`, `tsdown`, `typescript`, `vitest`, `wrangler`, `zod`

## Turborepo Pipeline

- `build` — cached, depends on upstream builds
- `check`, `format`, `lint`, `typecheck` — cached, no inter-package deps
- `deploy` — not cached, depends on `build` + `typecheck`
- `dev` — persistent, not cached
