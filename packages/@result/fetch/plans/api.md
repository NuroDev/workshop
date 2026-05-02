# API

## What it does

`@result/fetch` wraps the standard `fetch` so every failure mode surfaces as a discriminated `TaggedError` inside a `better-result` `Result`. It folds status-checking, abort/timeout disambiguation, body parsing, and optional schema validation into a single call that never throws.

## Exports

### `@result/fetch` (`src/index.ts`)

- `safeFetch(input, init?)` — main wrapper. Single signature; success and error types are derived from the option shape:
    - Success: `FetchSuccess<O>` — `Response` by default; `BodyFormatReturnType<F>` when `as: F` is set; the schema's parse return type when `schema` is set.
    - Error: `FetchErrorFor<O>` — only the tags whose triggering option is present (see below).
- Tagged error classes (all extend `better-result`'s `TaggedError`) and when each can appear:
    - `NetworkError` — always. `fetch` itself rejected. Carries `{ url, message, cause }`.
    - `HttpError` — always. Response failed `acceptStatus`. Carries `{ url, status, statusText, response, message }`.
    - `TimeoutError` — when `timeout` is set. Carries `{ url, message, timeoutMs }`.
    - `AbortError` — when `signal` is set. Carries `{ url, message }`.
    - `ParseError` — when `as` or `schema` is set. Carries `{ url, as, message, cause }`.
    - `ValidationError` — when `schema` is set. Carries `{ url, message, cause }`.
- `FetchError` — full discriminated union of the six tagged errors. Use as a widened type when you don't care about narrowing (e.g. shared utility functions).
- `FetchErrorFor<O>` / `FetchSuccess<O>` — the conditional types backing the option-driven narrowing.
- `BodyFormat` — `'arrayBuffer' | 'blob' | 'formData' | 'json' | 'text'`.
- `BodyFormatReturnType<F>` — the value returned by the matching `Response` body reader.
- `SafeFetchOptions` — extends `RequestInit` with `acceptStatus`, `as`, `schema`, `timeout`. No longer generic; the schema's parsed type is inferred per call via `FetchSuccess<O>`.

## Intended consumers

- Any worker or package in this repo that talks to an external HTTP API. First targets for migration:
    - `workers/foundation/src/lib/email.ts` — replaces inline `Result.tryPromise` + manual status checking.
    - `workers/valor/src/utils/discord.ts` — Discord webhook delivery.
    - `packages/@vlr-gg/parser/__tests__/drift/utils.ts` — drift test fetcher.

## Usage example

```ts
import { matchError } from 'better-result';
import { safeFetch } from '@result/fetch';
import { z } from 'zod';

const User = z.object({ id: z.string(), name: z.string() });

const user = await safeFetch('https://api.example.com/me', {
	headers: { authorization: `Bearer ${token}` },
	schema: User,
	timeout: 5_000,
});

if (user.isErr()) {
	// `schema + timeout` narrows to: HttpError | NetworkError | ParseError | ValidationError | TimeoutError
	// (no AbortError because no `signal` was passed)
	return matchError(user.error, {
		HttpError: (e) => `server said ${e.status}`,
		NetworkError: (e) => `offline: ${e.message}`,
		ParseError: () => 'bad body',
		TimeoutError: (e) => `slow (>${e.timeoutMs}ms)`,
		ValidationError: () => 'shape mismatch',
	});
}

console.log(user.value.name); // typed as string
```

### Narrowing caveat

`FetchErrorFor<O>` is shape-based. If an option's type is widened (e.g. `signal: maybeUndefined: AbortSignal | undefined`), the corresponding error is **not** included even if a value is passed at runtime. Pass options as object literals, or narrow the variable's type before calling, to get the tightest union. Use `FetchError` directly when you need the broad type — e.g. for a utility that wraps `safeFetch` and forwards the error.

## Build output

`tsdown` with `dts: true`, ESM only:

- `dist/index.mjs` + `dist/index.d.mts` — single entry

Configured in `tsdown.config.ts`; cleans `dist/` on non-watch builds.
