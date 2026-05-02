# Decisions

## 2026-05-02 — Vite + `@cloudflare/vite-plugin` over TanStack Start

**Context.** The SPA needs a build pipeline that emits both a Worker bundle and a static asset bundle, with HMR in dev. Foundation uses TanStack Start, which gives SSR + file-based routing in one package.

**Decision.** Use plain Vite with `@cloudflare/vite-plugin` and `@tanstack/router-plugin` for routing. No SSR.

**Consequences.** Lighter dependency footprint, simpler mental model (the Worker is just an API + asset host; the SPA is a normal Vite client app). We give up SSR — fine for a single-operator tool. If we later need OG image generation or marketing pages, we can add a separate worker (mirroring how `site` handles its prerender pass).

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
