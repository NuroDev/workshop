# Decisions

## 2026-05-02 — Bootstrap the first agent via API, not seed migration

**Context.** Original scaffold seeded a CEO + CMO + Engineer in
`0001_seed_agents.sql`. That conflated schema and data — the migration
system is for schema only — and forced every fresh deploy to start with
the same opinionated three-person org.

**Decision.** Drop the seed migration entirely. The empty-pod canvas
shows a "Welcome to your pod" CTA that opens the AddAgentDialog
pre-selected on the CEO template; the operator picks (or overrides) the
role and the existing `createAgent` server function handles it.

**Consequences.** Single source of truth for agent creation (the same
path the dialog uses for every subsequent agent). Operator can start
with whatever role they want, not just CEO. Migrations stay schema-only.

## 2026-05-02 — Workers AI Anthropic proxy as the only LLM path

**Context.** Initial gateway.ts had two paths: Anthropic SDK (with
`ANTHROPIC_API_KEY` and a baseURL override pointing at AI Gateway) for
proxied Anthropic, and `env.AI.run` for Workers AI native models. Two
auth surfaces, two env-var requirements, two failure modes.

**Decision.** Drop the Anthropic SDK path. All LLM calls go through
`env.AI.run('anthropic/<model>', ...)` which Cloudflare proxies and bills
through the account. The AI Gateway slug stays optional — passed as the
third arg to `env.AI.run` so calls show up in the gateway dashboard if
configured, but pod still works without one.

**Consequences.** No `ANTHROPIC_API_KEY` or `CF_ACCOUNT_ID` env vars to
provision. `@anthropic-ai/sdk` removed from deps. Model ids switch
format from Anthropic SDK style (`anthropic/claude-opus-4-7`) to Workers
AI style (`anthropic/claude-opus-4.7`). Trade-off: pod is now coupled to
Cloudflare's catalogue — if Anthropic ships a model before Cloudflare
proxies it, we wait. Acceptable given the platform alignment.

## 2026-05-02 — TanStack Start file routes, not Hono

**Context.** First iteration mounted Hono routers under `/api/auth`,
`/api/tickets`, `/api/agents`, `/api/events`. Worked fine but split the
codebase between TanStack Start (UI) and Hono (server) with two
different request-handling models.

**Decision.** Move every server endpoint to TanStack Start file routes
under `src/routes/api/`, each exporting a `Route` with
`server.handlers.GET/POST` blocks. Better Auth mounted at
`src/routes/api/auth/$.ts` (catch-all). Internal-call helpers move to
`createServerFn` in `src/actions/`. `requireOperator()` helper provides
the auth check; handlers early-return on the err branch.

**Consequences.** One request model. Hono dependency dropped from pod
entirely. `createServerFn` lets React components call server logic like
local functions (used by the route loader for SSR-prefetch + by the
session check in `__root.tsx`). Aligns with `workers/foundation`'s
pattern.

## 2026-05-02 — `@cloudflare/kumo` as the component library

**Context.** Need an accessible, design-token-based React component
library. Foundation uses raw Base UI primitives + custom Tailwind
components; that's labor-intensive.

**Decision.** Default to `@cloudflare/kumo` (Cloudflare's first-party
React + Tailwind library, built on Base UI underneath). Fall back to
Base UI + custom Tailwind only when Kumo lacks a primitive. Use
`@phosphor-icons/react` (Kumo's blessed icon set) instead of Lucide for
this project.

**Consequences.** Faster UI iteration, accessible by default, design
tokens stay coherent with the Cloudflare aesthetic. Trade-off: a
dependency on a Cloudflare lib that's still maturing — we accept that
risk because the project is single-tenant and we control upgrades.

Caveat: Kumo's CSS tokens use `light-dark()` which keys off the
document's `color-scheme` property, not Tailwind's `dark` class. If we
ever try a Kumo-styled surface again we'll need
`:root { color-scheme: dark; }` in `app.css` for the tokens to resolve
to the dark palette.

## 2026-05-02 — Hybrid DO (`agents` package) + Workflow

**Context.** Each agent needs persistent state, real-time UI sync, and
the ability to run multi-step LLM tasks that may sleep, retry, and
resume. Doing both in raw Workers is painful.

**Decision.** Use the Cloudflare `agents` package
(`Agent<Env, State>` extends `DurableObject`) for per-agent state,
scheduling, callable RPC, hibernation, and WebSocket sync. Spawn a
Cloudflare Workflow (`TaskWorkflow`) per ticket execution. Today the
workflow doesn't talk back to the DO (the comment + status update goes
through D1); when the tool loop lands and needs to update agent
in-memory state, it'll call DO callable methods.

**Consequences.** ~300 lines of DO boilerplate per agent disappear.
Workflows handle durability and observability for long-running tasks.
The split keeps "what the agent _is_" (DO) separate from "what the
agent is _doing right now_" (Workflow) — easy to reason about.

## 2026-05-02 — DO Facets and Dynamic Workflows deferred

**Context.** Two new Cloudflare features are tempting: DO Facets
(sandboxed child DOs with isolated SQLite, useful for agent-generated
tools) and Dynamic Workflows (multi-tenant Workflow dispatch).

**Decision.** Defer both. MVP keeps all tools as static TypeScript. Pod
is single-tenant.

**Consequences.** Simpler scaffold now. We can adopt DO Facets in v2
once the CEO agent can write its own tools at runtime. Dynamic
Workflows only matters if pod ever becomes a hosted SaaS.

## 2026-05-02 — `@xyflow/react` for the canvas

**Context.** The primary surface is a Railway-style canvas graph with
cards, edges, and pan/zoom. Building this from scratch is a project of
its own.

**Decision.** Use `@xyflow/react` (React Flow) with custom node and edge
types.

**Consequences.** Built-in pan/zoom/selection. Custom node types let us
match the desired aesthetic exactly. ~100 KB of JS we wouldn't otherwise
ship — acceptable for a single-operator tool that's behind auth.

Two implementation notes worth keeping:

- xyflow renders measured dimensions only on the client, so the canvas
  must be client-only (a `useEffect`-set `mounted` flag) to avoid a
  hydration mismatch.
- xyflow's `fitView` runs after the first measure, which causes a
  visible re-snap of the dotted background. Mount the canvas with
  `visibility: hidden` and flip it visible inside `onInit` after a
  synchronous `fitView({ duration: 0 })`.
