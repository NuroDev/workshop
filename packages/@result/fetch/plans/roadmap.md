# Roadmap

## Now

- Ship MVP `safeFetch` with the six-member `FetchError` union.
- Test coverage for every branch (status, network, timeout, abort, parse, validation).

## Next

- Migrate first in-repo consumer (likely `workers/valor/src/utils/discord.ts`) to validate the API in production-shaped code.
- Sibling body-reader helpers (`readJson(response, schema?)`, `readText(response)`) for cases where the caller already holds a `Response`.

## Later

- `retry` option that delegates to `Result.tryPromise`'s built-in retry config (backoff, attempts, retryable predicate).
- Request middleware / interceptors for shared concerns (auth header injection, request logging).
- Streaming-friendly helpers that don't materialise the whole body.

## Open questions

- **Function name** — `safeFetch` is the working name. Alternatives: `fetchResult`, `tryFetch`, or a default `fetch` re-export. `safeFetch` chosen for explicitness; revisit before tagging a stable version.
- **Default `as` when `schema` is set** — currently defaults to `'json'`. Should we instead require an explicit `as` to avoid surprising callers who pass a schema for a text payload?
- **Should `HttpError` eagerly clone the response?** The current design holds the original `Response`; if callers forget to consume the body the underlying connection may stay open. A `clone()` upfront would be safer but more allocation.
