# CLAUDE.md

`@nanoflare/config` — the config schema for nanoflare. A single Zod schema (`NanoflareConfigSchema`) is the source of truth for a worker's dev configuration; the CLI, dev server, and runtime all derive their types from it.

## Entry points

- `@nanoflare/config` → `src/index.ts` — exports `NanoflareConfigSchema`, `parseConfig`, `ConfigError`, and the `NanoflareConfig` / `NanoflareConfigInput` types.

## Critical rules

- Schema-first: never widen `NanoflareConfig` by hand; change the schema and let the types follow.
- `parseConfig` never throws; invalid input becomes a `ConfigError` (a `better-result` `TaggedError`) whose `message` is `z.prettifyError` output.
- Source files use relative imports (not `~/`) so sibling packages can alias `@nanoflare/config` straight to `src/index.ts` in their Vitest configs. Tests still use `~/`.
- `port: 0` is valid and means "pick a free ephemeral port"; don't "fix" the `min(0)`.

## Commands

| Command          | Description                            |
| ---------------- | -------------------------------------- |
| `pnpm build`     | Build with tsdown (outputs to `dist/`) |
| `pnpm test`      | Run tests once via Vitest              |
| `pnpm typecheck` | Type check via `tsc --noEmit`          |

## Plans

- [api](./plans/api.md) — exports, consumers, usage
- [roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions
- [decisions](./plans/decisions.md) — architectural decisions and rationale
