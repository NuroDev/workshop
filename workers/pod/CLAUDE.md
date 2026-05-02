# pod

Personal Cloudflare-native alternative to [paperclip.ing](https://paperclip.ing/) — one operator manages a hierarchy of AI "employees" they hire from a template picker (CEO, COO, CTO, CMO, CFO, Product, Engineer, Designer, Data, Sales, Operations, People, Support, Finance, Legal). Each agent is a Cloudflare **Agents SDK** instance backed by its own Durable Object. Tasks execute as **Workflows**. LLMs route through `env.AI.run('anthropic/...')` (Workers AI proxy — no Anthropic API key needed). The UI is a Railway-style canvas graph (dotted grid + agent cards + animated edges).

## Critical rules

- Vite plugin order is load-bearing: `cloudflare()` → `agents()` → `tanstackStart()` → `react()` → `tailwindcss()`. The `agents()` plugin Babel-transforms TC39 stage-3 decorators (`@callable()`) which oxc/rolldown don't yet support; without it the worker bundle has invalid syntax.
- Worker entry is `src/worker.ts` — it must keep re-exporting `EmployeeAgent` (DO) and `TaskWorkflow` for the bindings declared in `wrangler.jsonc`. The default fetch tries `routeAgentRequest` first (so WebSocket/agent RPC win the path race) then hands off to TanStack Start's `fetchHandler`.
- API endpoints are TanStack Start file routes under `src/routes/api/`, not a separate Hono router. Each handler calls `requireOperator()` first — `if (!auth.ok) return auth.response;`.
- Access Cloudflare bindings via `import { env } from 'cloudflare:workers'` inside request handlers; never at module top-level.
- All outbound HTTP (LLM calls, tool fetches) must go through `@result/fetch` — return `Result`, never throw.
- Component library is `@cloudflare/kumo`; reach for it before building custom Tailwind components. Icons via `@phosphor-icons/react`.
- Path alias: `~/*` → `./src/*`.
- Required secrets: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`. LLM calls go through `env.AI.run('anthropic/...')` so no Anthropic API key is needed (billing flows through the Cloudflare account).

## Quick commands

```bash
bun run dev                # vite + miniflare on :3100, with HMR
bun run build              # production bundle to ./dist/
bun run deploy             # build + wrangler deploy
bun run cf-typegen         # regenerate worker-configuration.d.ts
bun run db:generate        # drizzle-kit generate
bun run db:migrate:local   # apply D1 migrations locally
bun run db:migrate:remote  # apply D1 migrations to remote
bun run test               # vitest (Cloudflare Workers pool)
bun run typecheck          # tsgo --noEmit
```

## Plans

- [Architecture](./plans/architecture.md) — components, data flow, DO/Workflow/AI Gateway split, D1 schema, UI spec.
- [Roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions.
- [Testing](./plans/testing.md) — Vitest + Workers pool, fixtures, what's covered.
- [Decisions](./plans/decisions.md) — ADR log (Workers AI Anthropic proxy, bootstrap-via-API, TanStack Start, Kumo, xyflow, hybrid DO+Workflow, deferred DO Facets).

For workshop-wide style/toolchain rules, see [../../plans/style-guide.md](../../plans/style-guide.md) and [../../plans/toolchain.md](../../plans/toolchain.md).
