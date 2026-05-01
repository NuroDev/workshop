# CLAUDE.md

Type-safe HTTP client for VLR.gg, built on `untypeable`. Returns raw `Response` objects — no parsing, no error handling, no caching.

## Layout

```
src/
├── index.ts       # createTypeLevelClient<Router>() + region/tier code mapping
├── constants.ts   # BASE_URL, DEFAULT_HEADERS, EVENT_REGION_CODES, EVENT_TIER_CODES
└── router.ts      # untypeable route definitions (type-only)
```

Two package exports: `@vlr-gg/vlr-client` (the `client`) and `@vlr-gg/vlr-client/constants` (URL + header + code-map constants).

## Critical Rules

- Routes return raw `Response`. Always check `.ok` / `.status` at the call site — the client never throws on HTTP errors.
- `region` and `tier` query params on `/events` are silently mapped from friendly names (`'emea'`, `'vct'`) to VLR numeric codes via `PARAM_CODE_MAP`. Adding a new value requires updates in both `constants.ts` and `router.ts` input types.
- This package is a transport layer only. HTML parsing lives in `@vlr-gg/parser`; orchestration / scheduling lives in `workers/valor`.
- Path params (`:id`, `:slug`) are interpolated into the URL; everything else becomes a query string parameter.

## Commands

| Command                 | Description                         |
| ----------------------- | ----------------------------------- |
| `bun run build`         | Build with tsdown (ESM + `.d.mts`)  |
| `bun run dev`           | Watch-mode build                    |
| `bun run test`          | Vitest (MSW-mocked HTTP)            |
| `bun run test:coverage` | Vitest with v8 coverage             |
| `bun run typecheck`     | TypeScript type checking via `tsgo` |

## Path Alias

`~/*` → `./src/*` (`tsconfig.json`, `vitest.config.ts`).

## Plans

- [plans/api.md](./plans/api.md) — exports, routes, consumers, usage, build output.
- [plans/roadmap.md](./plans/roadmap.md) — Now / Next / Later / Open questions.
- [plans/decisions.md](./plans/decisions.md) — architectural decisions and rationale.
