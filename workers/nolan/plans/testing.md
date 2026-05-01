# Testing

## Status

No tests exist for `nolan` yet. There is no `__tests__/` directory, no `vitest.config.ts`, and no test script visible in the available artifacts. Coverage: 0%.

## Intended strategy

When tests are added they should follow the workshop-wide convention:

- **Runner**: Vitest.
- **Workers runtime**: `@cloudflare/vitest-pool-workers` (Miniflare) so tests exercise the real Workers runtime — required for Workflows, Queues, R2, and WASM module instantiation.
- **HTTP mocking**: MSW for any external HTTP (none currently used by this worker).
- **Hono**: use `testClient` from `hono/testing` for the fetch handler routes (`POST /`, `GET /status/:id`).
- **Fixtures**: place under `__tests__/fixtures/` once introduced.

## Areas worth covering first

- `renderFrame()` — that the WASM module instantiates and returns a non-empty PNG byte buffer for a known frame index.
- Queue consumer — message body shape parsing, R2 key formatting (`frames/<prefix>frame-NNNN.png`), retry on render failure.
- Workflow — `enqueue-frames` step batches correctly (TOTAL_FRAMES / ENQUEUE_BATCH_SIZE), poll loop terminates when R2 list count reaches `TOTAL_FRAMES`.
- HTTP routes — `POST /` returns 202 with `{ id, status, statusUrl }`; `GET /status/:id` proxies to the workflow.

See [roadmap.md](./roadmap.md) for the open question on overall test strategy.
