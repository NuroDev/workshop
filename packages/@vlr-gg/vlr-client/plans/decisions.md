# Decisions

## 2026-07-19 — User-Agent contact points at a real mailbox

**Context**: The default User-Agent advertised `+https://github.com/valor-gg`, a URL that does not host this project — a dead contact link defeats the purpose of an identifiable scraper UA. The `valo-tui` project's practice (a real, reachable contact so the source site can talk to the operator instead of silently blocking) prompted the audit.
**Decision**: `DEFAULT_HEADERS` now sends `Mozilla/5.0 (compatible; valor/1.0; +https://github.com/NuroDev)`, pointing at the operator's GitHub profile — a page that is guaranteed to exist regardless of where the code lives. The `Mozilla/5.0 (compatible; …)` shape is kept deliberately — VLR.gg has served this client under it since day one, and changing the UA _shape_ (not just the contact) risks different bot handling.
**Consequences**: VLR.gg can identify the project and reach the operator through the repo.

## 2026-05-01 — Adopted plans/ structure

**Context**: Per the workshop-wide convention adopted on 2026-05-01.
**Decision**: This package uses the standard package plans set (api / roadmap / decisions).
**Consequences**: CLAUDE.md is now an index; detail lives here.

## Untypeable for the type-level client

**Context**: We want a typed client over VLR.gg routes without shipping a runtime schema layer.
**Decision**: Use `untypeable` — `router.ts` declares routes purely at the type level via `initUntypeable()`, and `createTypeLevelClient<Router>()` produces the runtime caller.
**Consequences**: Zero bundle overhead from schemas, but no runtime validation of inputs or outputs. Callers receive a raw `Response`.

## Raw `Response` return values

**Context**: VLR.gg returns HTML, and downstream parsing lives in a separate `@vlr-gg/parser` package.
**Decision**: The client returns the raw `Response` and does no `.ok` check, parsing, or error wrapping.
**Consequences**: Keeps `vlr-client` a thin transport layer. Each consumer must handle status codes and body parsing.

## Silent mapping of `region` / `tier` to numeric codes

**Context**: VLR.gg's `/events` filter uses opaque numeric codes (e.g. `27` for EMEA). Calling code should not know these.
**Decision**: Accept friendly names (`'emea'`, `'vct'`) typed via `EventRegion` / `EventTier`, then translate through `PARAM_CODE_MAP` in `index.ts` using lookup tables in `constants.ts`.
**Consequences**: Cleaner consumer code, but the mapping is invisible from the call site — adding a new region/tier requires updates in both `constants.ts` and the router input types.

## Two package entries (`.` and `./constants`)

**Context**: Constants like `BASE_URL` and the region/tier code maps are sometimes useful standalone (e.g. for tests, mocks, or building URLs by hand).
**Decision**: Expose `@vlr-gg/vlr-client/constants` as a separate `tsdown` entry alongside the default client export.
**Consequences**: Consumers can import constants without pulling in the client, and tests can mock `BASE_URL` directly.
