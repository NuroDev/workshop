# Result fetch package

- Keep `safeFetch` non-throwing. Every failure must return a typed `TaggedError` inside `Result`.
- Add new failure modes to both `FetchError` and the option-gated `FetchErrorFor<O>` union.
- Keep the default accepted status range at 200 through 299 and use `acceptStatus` for exceptions.
- Do not consume the response body before returning `HttpError`.
- Preserve the `TimeoutError` and `AbortError` distinction when composing signals with `AbortSignal.any`.
- Keep schema validation library-agnostic through the `{ parse(input: unknown): T }` contract.
- Run `pnpm --filter @result/fetch build`, `typecheck`, and `test` after changes.
