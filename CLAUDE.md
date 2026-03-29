# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Bun + Turborepo monorepo for Cloudflare Workers and shared packages. Currently in early setup with no packages/workers deployed yet.

## Workspaces

- `packages/*` and `packages/@nurodev/*` — shared libraries (built with `tsdown`)
- `workers/*` — Cloudflare Workers (deployed with `wrangler`)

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
| `bun run typecheck`  | TypeScript type checking across all packages  |

## Toolchain

- **Package manager**: Bun v1.3.10+
- **Monorepo**: Turborepo v2.8.12
- **TypeScript**: v6.0.2 (strict mode, bundler resolution)
- **Formatter**: oxfmt (tabs, single quotes, trailing commas, 90 char width)
- **Linter**: oxlint (plugins: import, jsx-a11y, react, typescript, unicorn)
- **Build (libraries)**: tsdown
- **Workers**: wrangler v4.77.0

## Dependency Catalog

Shared dependency versions are pinned in the root `package.json` catalog:
`@cloudflare/workers-types`, `bumpp`, `tsdown`, `typescript`, `wrangler`, `zod`

## Turborepo Pipeline

- `build` — cached, depends on upstream builds
- `check`, `format`, `lint`, `typecheck` — cached, no inter-package deps
- `deploy` — not cached, depends on `build` + `typecheck`
- `dev` — persistent, not cached
