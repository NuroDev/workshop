# Architecture

## Component map

```
Operator Browser
  │ React SSR via TanStack Start (canvas + drawer + dialogs)
  │ @xyflow/react renders agent cards on a dotted grid
  │ react-query polls list/detail/SSE; canvas hydrates from a route loader
  ▼
Worker: workers/pod
  ├─ src/worker.ts           routeAgentRequest first, then fetchHandler
  ├─ TanStack Start          file routes (UI + /api/* server handlers)
  │   ├─ routes/__root.tsx   beforeLoad → getSession → context.session
  │   ├─ routes/index.tsx    canvas; loader prefetches agentsQueryOptions
  │   ├─ routes/login.tsx    passkey + email/password sign-in
  │   ├─ routes/settings.tsx account info, passkey CRUD, sign out
  │   ├─ routes/tickets.$id  thread + approve/reject
  │   └─ routes/api/         server-only handlers
  │       ├─ auth/$.ts       Better Auth catch-all
  │       ├─ tickets.ts      list + create (workflow dispatch)
  │       ├─ tickets.$id.ts  thread fetch
  │       ├─ tickets.$id.approve.ts / .reject.ts
  │       ├─ events.ts       SSE pulse stream
  │       └─ health.ts
  ├─ src/actions/*.action.ts createServerFn — listAgents, getAgentDetail,
  │                          createAgent, deleteAgent, updateAgent,
  │                          setAgentParent, getSession, ensureSession
  ├─ DO: EmployeeAgent       extends Agent<Env, EmployeeState> from `agents`
  │   └─ state               { role, name, model, persona, status,
  │                            currentTaskId, lastMessage, budgetUsedCents }
  ├─ Workflow: TaskWorkflow  load → mark in-progress → plan (LLM) →
  │                          write-comment → await-approval (no tool loop yet)
  └─ Bindings                DB (D1), ATTACHMENTS (R2), AI (Workers AI),
                             EMPLOYEE_AGENT (DO ns), TASK_WORKFLOW
```

## Data flow

1. Operator submits the assign-ticket form in the agent drawer →
   `POST /api/tickets`.
2. Tickets handler validates with zod, inserts a row in D1 with
   `status = 'backlog'`, then fires `env.TASK_WORKFLOW.create({
id: 'task-<ticketId>', params: { agentId, ticketId } })`. The deterministic
   workflow id makes accidental double-dispatch a no-op rather than two
   parallel runs.
3. `TaskWorkflow` runs. The whole body is wrapped in a `try/catch` that
   records a `⚠️ Task failed: <reason>` comment and flips the ticket to
   `rejected` on any throw (so a stuck `in_progress` ticket is impossible).
   The steps:
    1. `load-context` — fetch ticket + agent from D1.
    2. `mark-in-progress` — flip status so the canvas card's status dot
       pulses sky-blue.
    3. `plan` — `callLLM` via `env.AI.run('anthropic/...')`. Three
       exponential retries (5s, 25s, 125s). Persona falls back to the
       role's `*_PERSONA` constant if the agent's column is empty.
    4. `write-comment` — insert agent-authored comment with the LLM text.
    5. `await-approval` — flip status to `awaiting_approval` so the amber
       "Decision required" panel appears in `/tickets/$id`.
4. Every LLM call writes an `audit_log` row (tokens, cost_cents, model)
   and atomically increments `budgets.current_period_spent_cents`. The
   pre-call budget gate writes a separate `budget_blocked` row and refuses
   the call if the agent is over its cap.
5. Operator hits Approve / Reject in `/tickets/$id` → POST to
   `/api/tickets/$id/approve` (or `.reject`). The handler updates status,
   optionally appends an operator comment, and invalidates react-query
   caches so the canvas + drawer re-render immediately.

The "tool-call loop" — the CEO actually creating child tickets and dispatching
them to subordinates — isn't built yet. The current workflow is a single
LLM call that writes a recommendation; the operator manually creates child
tickets via the drawer. See the roadmap.

## D1 schema (Drizzle)

- `agents` — `id`, `role`, `name`, `persona`, `model`, `parent_agent_id`
  (self-FK for the org chart), `created_at`, `deleted_at`
- `tickets` — `id`, `title`, `body`, `parent_ticket_id`, `assignee_agent_id`,
  `status` (`backlog | in_progress | awaiting_approval | done | rejected`),
  `created_by`, timestamps
- `ticket_comments` — `id`, `ticket_id`, `author_type`, `author_id`, `body`,
  `attachments_json`, `structured_proposal_json`, `created_at`
- `audit_log` — `id`, `agent_id`, `action`, `ticket_id`, `payload_json`,
  `tokens_in`, `tokens_out`, `cost_cents`, `model`, `created_at`
- `budgets` — `agent_id` PK, `monthly_limit_cents`,
  `current_period_spent_cents`, `period_start`
- Better Auth tables (`user`, `session`, `account`, `verification`,
  `passkey`) live in the same D1.

ID prefixes: `agt_`, `tkt_`, `cmt_`, `aud_`. Fresh deploys ship with no
agents — the operator hires the first one (default: a CEO) from the empty-
state CTA on the canvas; `createAgent` server function is the single
bootstrap path. There is no seed migration.

## DO storage

The `EmployeeAgent` DO has SQLite enabled (`new_sqlite_classes` in
`wrangler.jsonc`) but currently only uses the agents-SDK-managed `state`
field. Per-agent SQL tables (`messages`, `memory`, `tool_calls`) are
planned for when the workflow gains the tool-call loop and needs an
agent-private scratchpad — see the roadmap.

## UI surface

Primary route `/` is the canvas. Agents render as custom `@xyflow/react`
nodes on a dotted-grid background:

- **Header strip**: role pill + status dot (idle / working / awaiting / paused).
- **Body**: name + model name.
- **Footer button**: active-task count, click to expand a list of recent
  task titles (each with a status dot).
- Paused agents (budget-blocked) get a rose ring.

Static edges show reporting structure (`parent_agent_id`); ephemeral
animated edges pulse for live agent-to-agent calls (driven by the SSE
stream from `/api/events`, currently a stub since the workflow doesn't
yet emit `delegate` audit rows).

Floating chrome:

- Top-left: **Add agent** button → opens the template picker dialog.
- Top-right: **Settings gear** → `/settings` (account + passkeys + sign out).
- Bottom-right: zoom in / out / fit-view (custom buttons matching the
  settings gear).

Drag interactions:

- Drag a card → moves it (position kept in memory until reload; only
  operator-touched cards persist their position across the 5s refetch).
- Drag a card's bottom handle to another card's top handle → sets the
  target's `parent_agent_id` (with cycle detection in the server fn).
- Drag a card's bottom handle to empty space → opens the add-agent
  dialog with that node pre-filled as the parent.
- Select an edge + Delete → clears the child's `parent_agent_id`.

Clicking a node opens a right-side drawer with: assign-new-ticket form,
model picker, budget meter, open tickets list, recent activity (audit
log entries with token counts + cost), persona viewer, and a delete
button.

Other routes: `/login`, `/settings`, `/tickets/$id`, `/debug-agent` (a
state-sync smoke-test surface from earlier in the build, kept for now).

No traditional ticket board exists. The graph _is_ the home screen.

## Bindings

| Binding              | Type           | Purpose                                                                                  |
| -------------------- | -------------- | ---------------------------------------------------------------------------------------- |
| `DB`                 | D1             | Org-level state (agents, tickets, comments, audit_log, budgets) + Better Auth tables     |
| `ATTACHMENTS`        | R2             | Files attached to ticket comments (no UI yet, ready for the email/web-fetch tools)       |
| `AI`                 | Workers AI     | All LLM calls go through `env.AI.run('anthropic/<model>')`. `remote: true` in dev too.   |
| `EMPLOYEE_AGENT`     | DO namespace   | Per-agent state + WebSocket sync (one DO per agent, hibernates when idle)                |
| `TASK_WORKFLOW`      | Workflow       | Durable per-ticket execution                                                             |
| `AI_GATEWAY_NAME`    | var (optional) | If set, calls are observed/cached by the AI Gateway with this slug; safely no-ops if not |
| `BETTER_AUTH_SECRET` | secret         | Session cookie signing                                                                   |
| `BETTER_AUTH_URL`    | secret         | Origin for passkey RPID                                                                  |

No `ANTHROPIC_API_KEY` is required — Workers AI bills the Anthropic proxy
through the Cloudflare account.
