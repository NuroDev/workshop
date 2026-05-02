# Roadmap

## Done

The MVP loop works end-to-end: sign up → empty pod → hire a CEO from the
template picker → assign a ticket → workflow runs → agent comment lands →
approve/reject. Specifically:

- Scaffold (TanStack Start + Cloudflare plugin + Kumo + xyflow + agents
  SDK + Workflows + Better Auth).
- D1 + Drizzle schema (agents, tickets, comments, audit_log, budgets;
  Better Auth tables alongside).
- Single squashed schema migration (`0000_adorable_santa_claus`); first
  agent bootstrapped via the in-app empty-state CTA (no seed migration).
- Better Auth (passkey + email/password bootstrap), `/login`, `/settings`
  with passkey CRUD + sign out.
- 15 role templates with personas (CEO, COO, CTO, CMO, CFO, Product,
  Engineer, Designer, Data, Sales, Operations, People, Support, Finance,
  Legal). Add agent via dialog; delete from drawer.
- Drag-to-connect (sets `parent_agent_id`) + drag-to-empty-space (opens
  add-agent dialog with parent pre-filled) + drag-to-disconnect.
- Manual card position preservation (only for cards the operator dragged).
- Per-agent model picker (drawer + add dialog), six Anthropic models via
  Workers AI proxy.
- `TaskWorkflow` with load → in-progress → plan (LLM) → comment →
  await-approval, plus failure recovery (try/catch posts a "Task failed"
  comment + flips to rejected).
- Budget gate refuses LLM calls when over cap, writes `budget_blocked`
  audit rows, surfaces as a rose ring on the canvas card.
- Audit log captures every call with tokens + cost cents.
- Canvas: dotted grid, hand-rolled tree layout, status pulses, expandable
  task list per card, custom Kumo-styled controls.
- SSR-prefetch via route loader so the canvas hydrates with data already
  in cache (no "Loading agents…" flicker).

## Next

- **Tool-call loop in `TaskWorkflow`** — let the CEO actually decompose
  a ticket and dispatch child tickets to subordinates via the existing
  `setAgentParent` / `createTicket` paths. This is the missing piece
  before the canvas's `delegate` SSE pulses do anything.
- **Persona + name editor** in the drawer. Server function (`updateAgent`)
  is already wired; only the model field is UI-exposed.
- **Auto-layout** for the canvas (dagre or elk-js) once the org grows
  past ~5 nodes — the hand-rolled tree positioning gets noisy fast.
- **Email tool** — wire a Cloudflare email binding so agents can send
  outbound mail. R2 binding already in wrangler.jsonc for attachments.
- **Web fetch tool** with allowlist + content extraction.
- **Multi-step approval gates** — let the CEO escalate to the operator
  with a structured proposal (the `structured_proposal_json` column on
  `ticket_comments` is in the schema, unused).
- **Per-agent SQLite usage** — the DO has `new_sqlite_classes` enabled
  but `this.sql` is never written today. Use it for `messages` and
  `tool_calls` once the tool loop creates per-agent state worth caching.

## Later

- **Durable Object Facets** — sandbox agent-generated tool code with
  isolated SQLite. Lets the CEO write its own tools at runtime.
- **Sandbox SDK** — give the engineer agent a real code-execution env.
- **Vectorize** — vector recall for long-form agent memory once SQLite
  full-text search isn't enough.
- **MCP server mode** — expose pod itself as an MCP server so external
  agents (Claude Desktop, etc.) can read ticket state and post comments.
- **Multi-tenant** — only if this becomes a SaaS. Would use Workers for
  Platforms + the `dynamic-workflows` package.
- **Light theme** — currently pinned to dark via `:root { color-scheme:
dark; }`. Kumo tokens already support it; just needs a toggle in
  settings.

## Open questions

- **Tool-call loop architecture** — Anthropic-style function calling on
  every step, or have the LLM emit JSON the workflow parses? The latter
  is more portable across providers but loses validation. Lean toward
  function calling since we're Anthropic-only via Workers AI.
- **Edge pulse transport** — SSE is fine for one operator. If we need
  bidirectional or multi-operator, route through a tiny "operator
  presence" Agent DO.
- **Inter-agent delegation as direct DO RPC vs. Queue** — direct RPC
  for MVP. Swap to a Queue if fanout-heavy patterns emerge.
- **Multiple roots (multiple CEOs)** — currently allowed, no UX
  enforcement. See the related discussion in chat — leaning toward
  letting the operator choose, possibly with a "root agent" concept
  decoupled from the role label.
