# Decisions

## 2026-05-02 — Tagged errors instead of plain `Error`

**Context**: This package's whole value proposition is letting callers exhaustively branch on failure modes — network vs timeout vs abort vs HTTP vs parse vs validation. With plain `Error` instances, callers must inspect strings or `instanceof` against ad-hoc classes.
**Decision**: Use `better-result`'s `TaggedError` factory for all six error variants and export them as a `FetchError` discriminated union. This is the first workspace in the repo to adopt `TaggedError`.
**Consequences**: Consumers can use `matchError` for compile-checked exhaustive handling. New failure modes must be added as new `TaggedError` classes and surfaced in the union, not as new fields on existing errors.

## 2026-05-02 — Validator-agnostic `schema` option

**Context**: We want optional response validation but coupling to zod (or any single library) makes the package heavier and less reusable.
**Decision**: The `schema` option accepts any `{ parse(input: unknown): T }` shape — zod, valibot, arktype, or hand-rolled all match. No runtime dependency on a validator.
**Consequences**: Type inference flows through the validator's `parse` return type. Validators that throw on mismatch (the common case) work out of the box; validators that return a `Result` are not specially supported in v0.

## 2026-05-02 — `HttpError` carries the full `Response`

**Context**: Non-2xx is an error, but consumers often need the body (server error JSON, `Retry-After` header, etc.).
**Decision**: `HttpError` holds the original `Response`. We do not consume the body before returning the error.
**Consequences**: Consumers can call `error.response.json()` themselves. Trade-off: an unconsumed response body may leave the underlying connection open until garbage collected. Callers that don't read the body should at least call `response.body?.cancel()`.

## 2026-05-02 — `timeout` composes with caller `signal` via `AbortSignal.any`

**Context**: A timeout-induced abort and a caller-induced abort are semantically different and should produce different tagged errors so consumers can branch (e.g. retry on timeout but not on cancellation).
**Decision**: When `timeout` is set we build an `AbortSignal.timeout(timeout)` and combine it with `init.signal` (if any) via `AbortSignal.any`. After the abort fires we inspect which underlying signal aborted to choose `TimeoutError` vs `AbortError`.
**Consequences**: Requires the runtime to support `AbortSignal.any` (Node 20.3+, Bun, modern Workers — all in scope here). Both signals must be alive long enough to inspect post-abort.

## 2026-05-02 — Option-driven error narrowing via conditional types

**Context**: The first cut of `safeFetch` returned the full `FetchError` union from every overload. `matchError` is exhaustive, so callers had to handle every tag — including `ParseError` for calls that didn't parse a body, or `ValidationError` for calls without a `schema`. That's busywork that grows with every new error tag.
**Decision**: Replace the three overloads with a single signature whose return type is computed by two conditional types — `FetchSuccess<O>` and `FetchErrorFor<O>`. An error tag is only present in the union when its triggering option is set (`timeout` → `TimeoutError`, `signal` → `AbortError`, `as`/`schema` → `ParseError`, `schema` → `ValidationError`). `NetworkError` and `HttpError` remain unconditional. `SafeFetchOptions` lost its `T` generic — the schema's parsed type is inferred per call from `O`.
**Consequences**: Callers get an exhaustive `matchError` whose keys exactly match the failure modes their call can produce. The narrowing is shape-based: an option typed as `AbortSignal | undefined` does not contribute `AbortError`. Callers who pass options as a typed variable (rather than an object literal) may need to assert or refine the type to recover the narrow union — the full `FetchError` export remains available for the widened case (e.g. utilities that forward the error).

## 2026-05-02 — Adopted plans/ structure

**Context**: Per the workshop-wide convention.
**Decision**: This package uses the standard package plans set (api / roadmap / decisions).
**Consequences**: `CLAUDE.md` is now an index; detail lives here.
