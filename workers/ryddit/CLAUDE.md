# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

**ryddit** is a Cloudflare Worker built on [Hono](https://hono.dev). It currently exposes a single `GET /` health route in `src/index.ts`.

## Commands

| Command           | Description                                               |
| ----------------- | --------------------------------------------------------- |
| `pnpm cf-typegen` | Regenerate `worker-configuration.d.ts`                    |
| `pnpm deploy`     | Deploy to Cloudflare                                      |
| `pnpm dev`        | Local dev with `wrangler dev`                             |
| `pnpm test`       | Run vitest once                                           |
| `pnpm test:watch` | Run vitest in watch mode                                  |
| `pnpm typecheck`  | Type-check via `tsgo` against `tsconfig` + tests tsconfig |

Run `check` / `format` / `lint` from the monorepo root, not this directory.

## Conventions

- `~/*` resolves to `src/*` (both in `tsconfig` and `vitest.config.ts`).
- Chain Hono handlers (`app.get(...).get(...)`) to preserve full route type inference.
- Regenerate `worker-configuration.d.ts` with `pnpm cf-typegen` after editing `wrangler.jsonc` bindings.
