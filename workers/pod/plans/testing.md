# Testing

Tests run via `vitest` with `@cloudflare/vitest-pool-workers` so DOs, Workflows, and bindings work against a real Workers runtime (Miniflare).

## What we test

- **Agent state mutation + SQLite persistence** across hibernation (`__tests__/agents/employee-agent.test.ts`).
- **Workflow step retry** on transient LLM failure with a mocked provider (`__tests__/workflows/task-workflow.test.ts`).
- **Budget gate** — refuses the LLM call when the agent is over cap; writes an `audit_log` row on success.

## What we don't test

- The SPA itself — tested manually via `bun run dev`. Adding component tests later if the canvas logic gets non-trivial.
- Better Auth flows — covered by `workers/foundation`'s tests; we use the same library and config.

## Conventions

- One file per worker module under `__tests__/`, mirroring the source path.
- Test file naming: `*.test.ts`.
- Use the `~/` alias for imports from `src/`.
- Mock the LLM provider at the `gateway.ts` boundary, not inside the workflow.
- Step IDs in workflow tests are unique per iteration (mirror the `valor` pattern — see `workers/valor/CLAUDE.md`).

## Running

```bash
bun run test         # one shot
bun run test:watch   # watch mode
```
