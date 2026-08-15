# Testing

Vitest runs on `@cloudflare/vitest-pool-workers`, with local KV namespaces and Workflow bindings.

## Coverage

- `__tests__/interactions.test.ts`: signed Discord interaction handling.
- `__tests__/lib/filter.test.ts`: career filter branches.
- `__tests__/lib/greenhouse.test.ts`: Greenhouse fetch and schema validation.
- `__tests__/lib/local-events.test.ts`: AI request localization, response validation, date bounds, canonical ids, and deduplication.
- `__tests__/lib/verify.test.ts`: Ed25519 verification.
- `__tests__/workflows/careers-watch.test.ts`: career notification and KV lifecycle.
- `__tests__/workflows/local-events.test.ts`: event digest and notify-once behavior.

## External calls

Greenhouse and Discord HTTP calls are mocked with MSW. The local-events unit test spies on `env.AI.run`; the Workflow tests use `mockStepResult` for `search-local-events`. `remoteBindings: false` prevents tests from reaching chargeable Workers AI services.

## State isolation

KV persists within a test file, so each suite deletes its keys in `beforeEach`. Every Workflow run uses a unique instance id.

## Gotchas

- Workflow step results cross a JSON boundary. Return plain arrays and objects, never a `Set`.
- The AI binding has no local simulator. Keep it mocked in automated tests.
- Discord permits at most ten embeds in one message, matching the local-event response limit.
