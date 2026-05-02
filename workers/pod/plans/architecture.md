# Architecture

## Component map

```
Operator Browser
  │ React SPA (Vite-bundled): canvas graph + side panels
  │ @xyflow/react renders agent nodes + edges
  │ useAgent() WS subscriptions per visible agent
  ▼
Worker: workers/pod
  ├─ Hono /api/*
  │   ├─ /api/auth/*       Better Auth (passkey only)
  │   ├─ /api/tickets/*    D1 CRUD + dispatch
  │   ├─ /api/agents/*     routeAgentRequest → DO
  │   └─ /api/events       SSE feed of edge_active pulses for the canvas
  ├─ Static assets         SPA bundle served via Cloudflare assets
  ├─ DO: EmployeeAgent     extends Agent<Env, EmployeeState>
  │   ├─ state             { role, persona, model, status, currentTaskId, budgetUsed }
  │   ├─ this.sql          messages, memory, tool_calls
  │   └─ @callable         assignTicket, delegate, requestApproval, chat
  ├─ Workflow: TaskWorkflow
  │   └─ steps             loadContext → plan → execute (tool-loop) → summarize → maybe-approve
  └─ Bindings              D1 (DB), R2 (ATTACHMENTS), AI (Workers AI), TASK_WORKFLOW,
                           EMPLOYEE_AGENT, ANTHROPIC_API_KEY, BETTER_AUTH_SECRET
```

## Data flow

1. Operator creates a ticket and assigns it to an agent → `POST /api/tickets`.
2. Tickets API inserts a row in D1, then calls `agentStub.assignTicket(ticketId)` on the assignee's DO.
3. The Agent DO logs to its `messages` SQLite table and fires `env.TASK_WORKFLOW.create({ ticketId, agentId })`.
4. `TaskWorkflow` runs:
    - `loadContext` — fetch ticket + agent state + relevant memory
    - `plan` — LLM call (Claude for senior roles, Workers AI for cheap roles) decomposes the task
    - `execute` — tool-call loop: pick step → tool invocation (web fetch, send email, delegate to a subordinate via another agent's `assignTicket`, request approval) → record result
    - `summarize` — produce a ticket comment
    - (conditional) `request_approval` — set ticket to `awaiting_approval`, post a structured proposal
5. Every LLM call writes an `audit_log` row (tokens, cost_cents, model). The pre-call budget gate refuses if the agent is over its cap.
6. The operator sees real-time updates because `useAgent` is subscribed to the assignee's DO state. Approval click → `POST /api/tickets/:id/approve` → resolves the agent's pending proposal → workflow continues.

## D1 schema (Drizzle)

- `agents` — `id`, `role`, `name`, `persona`, `model`, `parent_agent_id` (org chart), `created_at`, `deleted_at`
- `tickets` — `id`, `title`, `body`, `parent_ticket_id`, `assignee_agent_id`, `status` (`backlog | in_progress | awaiting_approval | done | rejected`), `created_by`, timestamps
- `ticket_comments` — `id`, `ticket_id`, `author_type`, `author_id`, `body`, `attachments_json`, `structured_proposal_json`, `created_at`
- `audit_log` — `id`, `agent_id`, `action`, `ticket_id`, `payload_json`, `tokens_in`, `tokens_out`, `cost_cents`, `model`, `created_at`
- `budgets` — `agent_id` PK, `monthly_limit_cents`, `current_period_spent_cents`, `period_start`

ID prefixes: `agt_`, `tkt_`, `cmt_`, `aud_`. Better Auth's own user/session tables are stored in the same D1.

## DO storage

The `EmployeeAgent` DO has SQLite enabled (`new_sqlite_classes` in `wrangler.jsonc`). Agent-private state lives there:

- `messages` — full conversation transcript with the operator and other agents
- `memory` — long-form scratchpad notes the agent writes to itself
- `tool_calls` — every tool invocation (input, output, latency, cost)

This keeps per-agent reads fast and lets the DO hibernate without losing state.

## UI surface

Primary route `/` is the canvas. Agents render as custom `@xyflow/react` nodes on a dotted-grid background. Static edges show reporting structure; ephemeral animated edges pulse for live agent-to-agent calls (driven by `/api/events` SSE). Clicking a node opens a right-side drawer with the agent's thread, persona editor, recent tool calls, and budget meter.

Secondary routes: `/agents/:id` (full-page agent view), `/tickets/:id` (thread + approve/reject), `/audit` (LLM cost log).

No traditional ticket board exists. The graph _is_ the home screen.

## Bindings

| Binding              | Type         | Purpose                                                                              |
| -------------------- | ------------ | ------------------------------------------------------------------------------------ |
| `DB`                 | D1           | Org-level state (agents, tickets, comments, audit_log, budgets) + Better Auth tables |
| `ATTACHMENTS`        | R2           | Files attached to ticket comments                                                    |
| `AI`                 | Workers AI   | Cheap-tier LLM calls (Llama, Mistral)                                                |
| `EMPLOYEE_AGENT`     | DO namespace | Per-agent state + WebSocket sync                                                     |
| `TASK_WORKFLOW`      | Workflow     | Durable per-ticket execution                                                         |
| `ANTHROPIC_API_KEY`  | secret       | Claude calls (routed via AI Gateway)                                                 |
| `AI_GATEWAY_NAME`    | var          | AI Gateway slug used to build the routed base URL                                    |
| `BETTER_AUTH_SECRET` | secret       | Session cookie signing                                                               |
| `BETTER_AUTH_URL`    | secret       | Origin for passkey RPID                                                              |
