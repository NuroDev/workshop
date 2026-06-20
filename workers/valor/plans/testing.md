# Testing

## Runner

- **Vitest** via `@cloudflare/vitest-pool-workers` (Miniflare). Tests run in the Workers runtime, not Node.
- Config: `vitest.config.ts`. Test root: `__tests__/`. Setup file: `__tests__/setup.ts`.
- `pnpm test` (single run) and `pnpm test:watch`.
- Typecheck via `tsgo --noEmit` against both `tsconfig.json` and `__tests__/tsconfig.json`.

## HTTP mocking

- **MSW**. `__tests__/mocks/server.ts` exposes the shared server.
- `__tests__/setup.ts` calls `server.listen({ onUnhandledRequest: 'bypass' })` and resets handlers between tests.
- There is **no** D1 setup — there is no database.

## Test layout

- `__tests__/utils/discord.test.ts` — embed builders + webhook POST behaviour.
- `__tests__/utils/matches.test.ts` — event allow-set, match filter, batch dispatch (drives `scheduleMatches()` directly, spying `MATCH_TRACKER.createBatch`). This is where the selection logic is asserted in detail.
- `__tests__/utils/match-tracker-helpers.test.ts` — pure helpers used by `MatchTrackerWorkflow`.
- `__tests__/workflows/match-discovery.test.ts` — `MatchDiscoveryWorkflow` wiring (all three steps run end to end; step failure errors the instance).
- `__tests__/workflows/match-tracker.test.ts` — full tracker workflow runs.

## Workflow tests

- Use `introspectWorkflowInstance` from `cloudflare:test` plus `env.MATCH_DISCOVERY.create({ id })` / `env.MATCH_TRACKER.create({ id, params })`.
- Use `instance.modify(m => m.disableRetryDelays())` when asserting on errored states to avoid waiting through real retry backoff.
- Don't assert dispatch targets through the `MatchDiscoveryWorkflow` boundary — a `createBatch` spy in the test isolate isn't observed inside the workflow run, and dispatching real (live/upcoming) trackers spawns long-running pollers. Keep target assertions at the `scheduleMatches` unit level; the discovery test only confirms the steps wire together.

## Fixtures

- Workflow tests import HTML via Vite's `?raw` suffix from `packages/@vlr-gg/parser/__tests__/fixtures/` so the parser fixture set is the single source of truth.

## Miniflare bindings (test)

`vitest.config.ts` injects `DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/test/test` and enables several `enable_nodejs_*` compatibility flags so MSW + the parser run cleanly under `workerd`.

## Gotchas

- The `@/*` alias points at `tests/` in `vitest.config.ts`, but the actual directory is `__tests__/` — use relative imports from test files. (`~/*` → `src/*` works correctly.)
- Step IDs in the polling loop are `fetch-${i}` / `poll-${i}` — keep them unique per iteration or workflow replay breaks.
