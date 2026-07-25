# Decisions

## 2026-07-25 — Rolldown watch + dispose-and-restart reload

**Context**: The PoC needs fast rebuilds and a correct (not necessarily seamless) reload story; workerd has no reload API.

**Decision**: Bundle with Rolldown's `watch` API writing to `.nanoflare/<name>/entry.mjs`; on `BUNDLE_END`, read the bundle and dispose-and-restart the `WorkerdRuntime`. Restarts are serialized (promise queue + generation counter) and skipped entirely when the bundle bytes are unchanged.

**Consequences**: Reloads are simple and deterministic; the unchanged-bundle skip is load-bearing (Rolldown double-builds on watch start, and a spurious restart resets in-flight connections). A seamless-handoff proxy is roadmap work.

## 2026-07-25 — Event-stream seam instead of direct logging

**Context**: The dev server needs console output for the CLI and observability for tests, without coupling to either.

**Decision**: `startDevServer` reports everything (bundle lifecycle, readiness, runtime stdout/stderr lines, errors) through a single `onEvent` callback; the console logger is merely the default handler.

**Consequences**: Tests assert on events (including entry-worker request logs) without capturing stdout; a future structured logger slots in without touching the dev server.

## 2026-07-25 — Bundling lives in the CLI for now

**Context**: A separate `@nanoflare/bundler` package was considered for modularity.

**Decision**: Keep Rolldown usage inside `src/dev-server.ts` until a second consumer exists.

**Consequences**: One less package to version; the extraction point is clean (the watcher block) when `nanoflare build` arrives.
