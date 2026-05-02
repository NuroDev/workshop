# Roadmap

## Now (MVP)

- Scaffold (Vite + CF plugin + Kumo, wrangler bindings, plans, CLAUDE.md)
- D1 + Drizzle schema (agents, tickets, comments, audit_log, budgets)
- Better Auth (passkey only) gating the operator
- `EmployeeAgent` skeleton (state + one `@callable chat()`) + state-sync smoke test from the SPA
- AI Gateway client with cost recording into `audit_log`
- `TaskWorkflow` (loadContext → plan → summarize), then add tool-call loop
- Tickets API + workflow dispatch on assign
- Canvas UI with dotted grid + agent-node + reporting edges (hard-coded layout)
- Live edge pulses via `/api/events` SSE
- Agent drawer + ticket detail + approve/reject
- Seed CEO + CMO + Engineer agents
- Budget gate (pre-call refusal + auto-pause + UI surfacing)

## Next

- **Auto-layout** for the canvas (dagre or elk-js) once the org grows past ~5 nodes.
- **Email tool** — send-email tool wired to the Cloudflare email binding.
- **Web fetch tool** with allowlist + content extraction.
- **Memory pruning** — summarize old conversation history when DO SQLite gets large.
- **Persona editor** in the drawer with live-reload.
- **Multi-step approval gates** (CEO → operator escalation chains).

## Later

- **Durable Object Facets** — sandbox agent-generated tool code with isolated SQLite. Lets the CEO write its own tools at runtime without touching the supervisor's DB.
- **Sandbox SDK** — give the engineer agent a real code-execution environment.
- **Vectorize** — vector recall for long-form agent memory once SQLite full-text search isn't enough.
- **MCP server mode** — expose `pod` itself as an MCP server so external agents (Claude Desktop, etc.) can read ticket state and post comments.
- **Multi-tenant** — only if this becomes a SaaS. Would use Workers for Platforms + Dynamic Workflows.

## Open questions

- **Engineer-agent code execution** — stub with web-fetch-only for MVP; circle back on Sandbox SDK when needed.
- **Edge pulse transport** — SSE is simplest for one operator. If we need bidirectional or multi-operator, route through a tiny "operator presence" Agent DO.
- **Inter-agent message routing** — direct DO-to-DO RPC for MVP. If we ever need fanout or queueing, swap to a Cloudflare Queue.
- **Model selection per role** — hard-coded in `prompts.ts` for now; eventually expose in the persona editor.
