# CLAUDE.md

`@result/fetch` — safe `fetch` wrapper built on `better-result`. Every failure mode (network, timeout, abort, non-2xx, body parse, schema validation) surfaces as a discriminated `TaggedError` inside a `Result`, so callers get exhaustive error handling via `matchError` instead of brittle string checks.

## Entry points

- `@result/fetch` → `src/index.ts` — exports `safeFetch`, the six tagged error classes (`NetworkError`, `TimeoutError`, `AbortError`, `HttpError`, `ParseError`, `ValidationError`), and the `FetchError` / `FetchErrorFor` / `FetchSuccess` / `BodyFormat` / `BodyFormatReturnType` / `SafeFetchOptions` types.

## Critical rules

- `safeFetch` **never throws** — every path resolves to `Result.ok(...)` or `Result.err(<TaggedError>)`. New failure modes must be added as tagged errors to the `FetchError` union _and_ to `FetchErrorFor<O>` (gated on whichever option enables them).
- The error union returned by `safeFetch` is narrowed by `FetchErrorFor<O>`: a tag is only included when its triggering option is present in `init` (`timeout` → `TimeoutError`, `signal` → `AbortError`, `as`/`schema` → `ParseError`, `schema` → `ValidationError`; `NetworkError` and `HttpError` are always present). The narrowing is shape-based — see `plans/api.md` for the caveat.
- The default `acceptStatus` is `status >= 200 && status < 300`. Override it (e.g. for expected 404s) instead of branching on `HttpError` after the fact.
- `HttpError` carries the original `Response` so callers can read the body. Do **not** consume the body inside `safeFetch` when an HTTP error is returned.
- `timeout` is composed with the user's `signal` via `AbortSignal.any` — the resulting `TimeoutError` vs `AbortError` distinction depends on which signal aborted first. Don't simplify by treating all aborts the same.
- The `schema` option is validator-agnostic: any `{ parse(input: unknown): T }` shape works (zod, valibot, arktype). Do not couple to a specific library.
- `~/` maps to `./src/` (configured in both `tsconfig.json` and `vitest.config.ts`).
- Tests live in `__tests__/**/*.test.ts`. External HTTP is mocked with MSW — handlers go in `__tests__/mocks/server.ts`; setup in `__tests__/setup.ts` enforces `onUnhandledRequest: 'error'`.

## Commands

| Command                 | Description                            |
| ----------------------- | -------------------------------------- |
| `bun run build`         | Build with tsdown (outputs to `dist/`) |
| `bun run dev`           | Watch build                            |
| `bun run test`          | Run all tests once via Vitest          |
| `bun run test:watch`    | Run tests in watch mode                |
| `bun run test:coverage` | Run tests with coverage report         |
| `bun run typecheck`     | Type check via `tsgo --noEmit`         |

Run a single test: `bun vitest run __tests__/safe-fetch.test.ts`.

## Plans

- [api](./plans/api.md) — exports, consumers, usage, build output
- [roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions
- [decisions](./plans/decisions.md) — architectural decisions and rationale
