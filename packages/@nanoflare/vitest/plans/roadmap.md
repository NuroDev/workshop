# Roadmap

## Now

- Execution core shipped and proven end to end: bundle → workerd → real pass/fail states.

## Next

- The Vitest plugin itself: a Vite plugin whose `configureVitest` hook sets `project.config.poolRunner` (a `PoolRunnerInitializer` returning a `PoolWorker`) and `project.config.pool`, so users add one plugin instead of hand-writing config.
- Streaming results: the current harness returns everything at the end of one `fetch`. Vitest wants task updates as they happen, which needs a persistent channel (WebSocket) rather than a single response.
- Forward `console` output from inside workerd to Vitest's reporters.
- Resolve `describe`/`test`/`expect` imported from `vitest` (what users actually write) onto the bundled `@vitest/runner` instance — likely a bundler alias.

## Later

- `expect` support via `@vitest/expect`, and snapshots via a loopback service to Node for file I/O.
- Access to the worker under test from tests (`SELF`-style), plus bindings.
- Per-test isolated storage once stateful resources return.

## Open questions

- How much of Vitest's protocol is worth reimplementing on `@vitest/runner` versus exposing a smaller, nanoflare-native reporting contract?
- Can `vitest/worker`'s global-scope initialisation be avoided with a `compatibilityFlag` rather than stubs? Worth re-testing on future workerd releases.
