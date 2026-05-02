# Testing

**Honest current state**: pod has no automated tests yet. The
`__tests__/` directory exists, but nothing's in it. Everything has been
hand-tested in `bun run dev` against a real Workers runtime.

## What we'd want when tests land

The following are the load-bearing things — adding tests for them first
will pay back the most.

- **Workflow happy path** — `TaskWorkflow` runs through load → plan →
  comment → await-approval with a mocked `callLLM`. Verify the ticket
  ends in `awaiting_approval` and a single agent comment is inserted.
- **Workflow failure path** — the try/catch wrapper writes the
  `⚠️ Task failed:` comment and flips status to `rejected` when the
  `plan` step throws. Re-throws so wrangler observability still records
  the failure.
- **Budget gate** — `checkBudget` returns `Err(BudgetExceededError)`
  when `current_period_spent_cents >= monthly_limit_cents`, writes a
  `budget_blocked` audit row, and `callLLM` short-circuits without
  hitting the AI binding.
- **Server function auth** — `createAgent`, `deleteAgent`,
  `setAgentParent`, `updateAgent` all throw `Unauthorized` when called
  without a session.
- **`setAgentParent` cycle detection** — refuses parent assignments
  that would create a cycle in the org chart.

## Conventions (for when we write them)

- Use `vitest` with `@cloudflare/vitest-pool-workers` so the tests run
  against Miniflare with the real DO + Workflow + D1 bindings.
- One file per source module under `__tests__/`, mirroring the source
  path (e.g. `__tests__/workflows/task-workflow.test.ts`).
- Test file naming: `*.test.ts`.
- Use the `~/` alias for imports from `src/`.
- Mock the LLM at the `gateway.ts` boundary, not inside the workflow —
  the workflow should be transparent to provider swap.
- Step IDs in workflow tests must be unique per iteration (mirror the
  `valor` pattern — see `workers/valor/CLAUDE.md`).

## What we won't test here

- The SPA itself — manual via `bun run dev` until something gets
  non-trivial enough to justify a Playwright pass.
- Better Auth flows — covered by `workers/foundation`'s tests; pod uses
  the same library and most of the same config.

## Running

```bash
bun run test         # one shot
bun run test:watch   # watch mode
```
