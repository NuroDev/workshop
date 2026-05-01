# Decisions

## 2026-05-01 — Adopted plans/ structure

**Context**: Per the workshop-wide convention adopted on 2026-05-01.
**Decision**: This package uses the standard package plans set (api / roadmap / decisions).
**Consequences**: CLAUDE.md is now an index; detail lives here.

## Custom selector engine instead of a CSS selector library

**Context**: VLR.gg parsing only needs a small subset of CSS selector syntax.
**Decision**: `src/utils/dom.ts` implements its own `querySelector` / `querySelectorAll` supporting `tag.class1.class2#id[attr="val"]` only. No descendant combinators — nested queries chain `querySelector` calls.
**Consequences**: Zero dependency on `cheerio` / `css-select`; smaller bundle. Trade-off: contributors must know to chain calls instead of writing `'.a .b'`.

## Parsers return `Result`, never throw

**Context**: Consumers (the Valor worker) need to surface failures to a Workflow's retry mechanism, not catch exceptions.
**Decision**: All `parse*` functions return `Result<T, Error>` from `better-result`.
**Consequences**: Call sites must `.isErr()`-check. Errors compose cleanly with the rest of the worker's `Result`-based flow.

## Split `/types` entry point

**Context**: Some consumers (Discord embed builders, helpers) only need the parsed shapes, not the parser code.
**Decision**: `@vlr-gg/parser/types` is a separate `tsdown` entry that re-exports `src/types/`.
**Consequences**: Type-only imports stay zero-runtime. Adds a second entry to `tsdown.config.ts` to maintain.

## VLR's `data-utc-ts` is treated as US Eastern, not UTC

**Context**: The attribute is mislabeled by VLR.gg — values are actually Eastern time, not UTC.
**Decision**: `parseVlrTimestamp` (in `src/utils/shared.ts`) converts assuming EST/EDT and emits a true UTC ISO string.
**Consequences**: Don't "fix" the parser by trusting the attribute name. Documented in `workers/valor/CLAUDE.md` as well.

## Workspace dep on `@vlr-gg/vlr-client` for `BASE_URL` only

**Context**: URL normalization needs the VLR base URL.
**Decision**: Pull `BASE_URL` from `@vlr-gg/vlr-client` rather than redefining it.
**Consequences**: One workspace runtime dep. If `@vlr-gg/vlr-client` ever exports more constants the parser needs, they come from the same place.
