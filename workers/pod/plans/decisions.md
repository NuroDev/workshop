# Decisions

## 2026-05-02 — Migrated to TanStack Start

**Context.** Initial scaffold used plain Vite + `@tanstack/router-plugin` because of an early misread of "Vite + Cloudflare plugin" as "no SSR." The real intent was to follow `workers/foundation`'s TanStack Start pattern — full-stack React on Workers with file-based server routes and `createServerFn` actions.

**Decision.** Add `@tanstack/react-start`, drop the standalone router plugin (TanStack Start brings its own), drop `index.html` (TanStack Start renders HTML via `__root.tsx`), and convert the entire `/api/*` Hono router to file routes under `src/routes/api/*` with `server.handlers.GET/POST` blocks. Better Auth is mounted at `src/routes/api/auth/$.ts` (catch-all) and uses `tanstackStartCookies()`. Auth gating uses TanStack Router's `beforeLoad` + `redirect` rather than a wrapping `SignInGate` component.

Per-request authenticated session is read via the new `requireOperator()` helper (`src/lib/auth/require-operator.ts`) that returns `{ ok: true, operator }` or `{ ok: false, response: 401 }` — handlers early-return on the err branch.

**Consequences.** Source layout flattens — no more `src/worker/` vs `src/client/` split. Server actions can be defined as `createServerFn(...)` and called like local functions from React components (used today only for `getSession`; more migration as we add forms). Aligns with foundation so future workshop conventions stay coherent. The Hono dependency is no longer needed for pod and is removed. Bundle gets larger because TanStack Start brings its own runtime, but the operator-only deploy is fine.

## 2026-05-02 — `@cloudflare/kumo` as the component library

## 2026-05-02 — `@cloudflare/kumo` as the component library

**Context.** Need an accessible, design-token-based React component library. Foundation uses raw Base UI primitives + custom Tailwind components; that's labor-intensive.

**Decision.** Default to `@cloudflare/kumo` (Cloudflare's first-party React + Tailwind library, built on Base UI underneath). Fall back to Base UI + custom Tailwind only when Kumo lacks a primitive. Use `@phosphor-icons/react` (Kumo's blessed icon set) instead of Lucide for this project.

**Consequences.** Faster UI iteration, accessible by default, design tokens stay coherent with the Cloudflare aesthetic. Trade-off: a dependency on a Cloudflare lib that's still maturing — we accept that risk because the project is single-tenant and we control upgrades.

## 2026-05-02 — Hybrid DO (`agents` package) + Workflow

**Context.** Each agent needs persistent state, real-time UI sync, and the ability to run multi-step LLM tasks that may sleep, retry, and resume. Doing both in raw Workers is painful.

**Decision.** Use the Cloudflare `agents` package (`Agent<Env, State>` extends `DurableObject`) for per-agent state, scheduling, callable RPC, hibernation, and WebSocket sync. Spawn a Cloudflare Workflow (`TaskWorkflow`) per ticket execution; the Workflow reports back to the Agent DO via stub RPC.

**Consequences.** ~300 lines of DO boilerplate per agent disappear. Workflows handle durability and observability for long-running tasks. The split keeps "what the agent _is_" separate from "what the agent is _doing right now_" — easy to reason about.

## 2026-05-02 — DO Facets and Dynamic Workflows deferred

**Context.** Two new Cloudflare features are tempting: DO Facets (sandboxed child DOs with isolated SQLite, useful for agent-generated tools) and Dynamic Workflows (multi-tenant Workflow dispatch).

**Decision.** Defer both. MVP keeps all tools as static TypeScript in `src/worker/agents/tools.ts`. Pod is single-tenant.

**Consequences.** Simpler scaffold now. We can adopt DO Facets in v2 once the CEO agent can write its own tools at runtime. Dynamic Workflows only matters if pod ever becomes a hosted SaaS.

## 2026-05-02 — `@xyflow/react` for the canvas

**Context.** The primary surface is a Railway-style canvas graph with cards, edges, and pan/zoom. Building this from scratch is a project of its own.

**Decision.** Use `@xyflow/react` (React Flow) with custom node and edge types.

**Consequences.** Built-in pan/zoom/minimap/selection. Custom node types let us match the desired aesthetic exactly. ~100 KB of JS we wouldn't otherwise ship — acceptable for a single-operator tool that's behind auth.
