# Testing

## Status

No tests in this worker. `src/index.ts` is a one-line re-export of
`@getcirrus/pds`; the testable surface lives in the upstream package.

There is no `__tests__/` directory, no `vitest.config.ts`, and no test scripts
in `package.json`.

## If tests are added

Follow the workshop convention:

- **Runner**: Vitest with `@cloudflare/vitest-pool-workers` (Miniflare) so the
  Workers runtime, Durable Object, and R2 bindings are exercised end-to-end.
- **HTTP mocking**: MSW for any external HTTP (e.g. PLC directory, source PDS
  during migration).
- **Fixtures**: keep alongside tests under `__tests__/fixtures/`.
- **Coverage**: `@vitest/coverage-v8` (root catalog).

Smoke checks worth automating if/when tests are added:

- `GET /xrpc/_health` returns 200.
- `GET /.well-known/did.json` returns the configured DID document with the
  `SIGNING_KEY_PUBLIC` value.

## Manual verification

```bash
bun run dev
curl http://localhost:5173/xrpc/_health
curl http://localhost:5173/.well-known/did.json
bun pds status --dev
```
