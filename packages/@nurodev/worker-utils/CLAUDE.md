# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Type-safe scheduling utility for Cloudflare Workers. Provides `ScheduleController` for registering cron-triggered task handlers and `createTask` for type-safe handler creation. Zero runtime dependencies.

## Commands

| Command                 | Description                    |
| ----------------------- | ------------------------------ |
| `bun run build`         | Build with tsdown (ESM output) |
| `bun run test`          | Run Vitest tests               |
| `bun run test:coverage` | Run tests with v8 coverage     |
| `bun run typecheck`     | TypeScript type checking       |

## Architecture

- `src/schedule-controller.ts` — Core implementation: `ScheduleController` class, `createTask` helper, and types
- `src/index.ts` — Public API re-exports
- `__tests__/` — Vitest tests

## Key Patterns

- **Path alias**: `~/*` maps to `src/*`
- **`createTask` is an identity function** — it exists purely for TypeScript type inference, not runtime behavior
- **Cron matching is exact string comparison** — no parsing or normalization; expressions must match exactly as registered
- **Parallel execution** — multiple handlers for the same cron run via `Promise.all()`
- **ESM only** — tsdown configured for ESM format; `cloudflare:workers` is never bundled
