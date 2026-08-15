# Testing

Vitest on the Workers pool (`@cloudflare/vitest-pool-workers`), so code runs in Miniflare with real `CAREERS_STATE` KV and the `CAREERS_WATCH` workflow binding — not Node shims.

## Layout

- `__tests__/fixtures/greenhouse-jobs.ts` — a trimmed Greenhouse response with one role per filter branch (ids 1001 + 1005 match).
- `__tests__/interactions.test.ts` — the Hono `/interactions` route.
- `__tests__/lib/*.test.ts` — `greenhouse` (schema), `filter` (predicate truth table), `verify` (Ed25519).
- `__tests__/mocks/server.ts` — empty MSW server; handlers are registered per-test with `server.use(...)`.
- `__tests__/setup.ts` — starts the MSW server (`onUnhandledRequest: 'bypass'`).
- `__tests__/workflows/careers-watch.test.ts` — end-to-end workflow via `introspectWorkflowInstance`.

Use **relative imports** in tests (`../../src/...`); only the `~` → `src` alias is configured for vitest.

## HTTP mocking

External calls are mocked with MSW: the Greenhouse `/jobs` endpoint and Discord's `POST /channels/:channelId/messages`. The Discord handler reads the request body to capture posted role titles, which the workflow tests assert on (and use to prove notify-once across two runs).

## Signatures

`verify.test.ts` and `interactions.test.ts` generate a real Ed25519 keypair with `crypto.subtle.generateKey` and sign `timestamp + body`. `interactions.test.ts` passes a custom `env` (with the generated public key) into `app.fetch(request, env)`, so the signed request verifies against a key whose private half the test controls.

## State isolation

KV persists within a test file, so `beforeEach` deletes `seen-job-ids` / `ignored-job-ids` to keep cases independent. Each workflow run uses a distinct instance id.

## Gotchas

- `step.do()` returns are JSON-serialized — pass plain arrays/objects across boundaries, never a `Set`.
- MSW matches by path; the `?content=true` query on the Greenhouse URL is ignored by the handler, which is fine.
