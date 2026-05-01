# API

## What it does

`@result/fetch` wraps the standard `fetch` so every failure mode surfaces as a discriminated `TaggedError` inside a `better-result` `Result`. It folds status-checking, abort/timeout disambiguation, body parsing, and optional schema validation into a single call that never throws.

## Exports

### `@result/fetch` (`src/index.ts`)

- `safeFetch(input, init?)` — main wrapper. Three overloads:
    - No `as`/`schema` → `Promise<Result<Response, FetchError>>`
    - `as: BodyFormat` → `Promise<Result<unknown, FetchError>>`
    - `schema: { parse(input): T }` → `Promise<Result<T, FetchError>>` (`as` defaults to `'json'`)
- Tagged error classes (all extend `better-result`'s `TaggedError`):
    - `NetworkError` — `fetch` itself rejected (DNS, connection refused, etc.). Carries `{ url, message, cause }`.
    - `TimeoutError` — request exceeded `timeout`. Carries `{ url, message, timeoutMs }`.
    - `AbortError` — caller-provided `signal` aborted. Carries `{ url, message }`.
    - `HttpError` — response failed `acceptStatus`. Carries `{ url, status, statusText, response, message }`.
    - `ParseError` — body reader (`response[as]()`) threw. Carries `{ url, as, message, cause }`.
    - `ValidationError` — `schema.parse(body)` threw. Carries `{ url, message, cause }`.
- `FetchError` — discriminated union of the six tagged errors above.
- `BodyFormat` — `'arrayBuffer' | 'blob' | 'formData' | 'json' | 'text'`.
- `SafeFetchOptions<T>` — extends `RequestInit` with `acceptStatus`, `as`, `schema`, `timeout`.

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
	return matchError(user.error, {
		AbortError: () => 'cancelled',
		HttpError: (e) => `server said ${e.status}`,
		NetworkError: (e) => `offline: ${e.message}`,
		ParseError: () => 'bad body',
		TimeoutError: (e) => `slow (>${e.timeoutMs}ms)`,
		ValidationError: () => 'shape mismatch',
	});
}

console.log(user.value.name); // typed as string
```

## Build output

`tsdown` with `dts: true`, ESM only:

- `dist/index.mjs` + `dist/index.d.mts` — single entry

Configured in `tsdown.config.ts`; cleans `dist/` on non-watch builds.
