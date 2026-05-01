# CLAUDE.md

`@vlr-gg/parser` — HTML scraping library that parses VLR.gg (Valorant esports) pages into structured TypeScript data using `htmlparser2` + `domhandler` and a custom lightweight selector engine.

## Entry points

- `@vlr-gg/parser` → `src/index.ts` — exports `parseEvent`, `parseEvents`, `parseMatch`, `parseMatches`. DOM utilities are internal.
- `@vlr-gg/parser/types` → `src/types.ts` — barrel of per-domain types from `src/types/`.

## Critical rules

- All `parse*` functions return `Result<T, Error>` from `better-result`. They **never** throw — call sites must `.isErr()`-check.
- The custom selector in `src/utils/dom.ts` supports only `tag.class#id[attr="val"]`. **No descendant combinators** — chain `querySelector` calls for nested lookups.
- VLR's `data-utc-ts` is **mislabeled** — it's US Eastern time, not UTC. `parseVlrTimestamp` handles the EST/EDT conversion. Don't "fix" it by trusting the attribute name.
- DOM utilities and shared helpers stay internal. Only the four `parse*` functions and the `/types` barrel are public.
- Tests use saved HTML fixtures via Vite's `?raw` suffix. Drift tests in `__tests__/drift/` compare snapshots against live VLR pages and skip when offline.

## Commands

| Command                 | Description                            |
| ----------------------- | -------------------------------------- |
| `bun run build`         | Build with tsdown (outputs to `dist/`) |
| `bun run dev`           | Watch build                            |
| `bun run test`          | Run all tests once via Vitest          |
| `bun run test:watch`    | Run tests in watch mode                |
| `bun run test:coverage` | Run tests with coverage report         |
| `bun run typecheck`     | Type check via `tsgo --noEmit`         |

Run a single test: `bun vitest run __tests__/parsers/match-detail.test.ts`.

## Path alias

`~/` → `src/` (configured in `tsconfig.json` and `vitest.config.ts`).

## Workspace dependencies

- `@vlr-gg/vlr-client` — provides `BASE_URL` for URL normalization. The only workspace runtime dep.

## Plans

- [plans/api.md](plans/api.md) — what it parses, exports, consumers, usage, build output
- [plans/roadmap.md](plans/roadmap.md) — Now / Next / Later / Open questions
- [plans/decisions.md](plans/decisions.md) — architectural decisions and rationale
