# Decisions

## 2026-06-30 — `/interactions` validates headers with zod and returns JSON only

**Context:** The route hand-checked the signature headers with `c.req.header(...)` and mixed `c.text(...)` (errors) with `c.json(...)` (interaction responses), so the content type varied by code path.

**Decision:** Validate the `X-Signature-Ed25519` / `X-Signature-Timestamp` headers with `@hono/zod-validator` (`zValidator('header', …)`), and return JSON from every branch — success payloads and `{ error }` responses alike.

**Consequences:** Header presence is enforced declaratively before the handler runs (missing → `401`), and clients get one predictable content type. Discord interaction responses are JSON anyway, so this also matches what Discord expects. Adds `@hono/zod-validator` to the catalog.

## 2026-06-30 — Greenhouse JSON API instead of DOM scraping or Browser Rendering

**Context:** The task suggested reusing the `@vlr-gg/parser` DOM approach, or a Browser Rendering binding, to scrape `cloudflare.com/careers/#open-roles`.

**Decision:** Use Cloudflare's Greenhouse board API (`boards-api.greenhouse.io/v1/boards/cloudflare/jobs?content=true`) directly.

**Consequences:** The careers page is rendered client-side, so DOM parsing of the static HTML would find nothing and a browser binding would add cost and fragility for data already published as clean JSON. We get `departments`, `offices`, and `absolute_url` for free. Trade-off: the API is undocumented; a zod schema guards against shape drift. The `@vlr-gg` packages are untouched.

## 2026-06-30 — Match Trust & Safety by department only

**Context:** "Include trust & safety in the listing" is ambiguous — title, department, or body text. These select different roles (department → 5, body phrase → 3, with different London overlap).

**Decision:** Match the Greenhouse **department** name containing `trust & safety` (with `and`/`&` normalized). London is matched on office names.

**Consequences:** Cleanest signal and the one that currently surfaces a London role. If the desired scope changes, the constants live in `src/lib/filter.ts`.

## 2026-06-30 — Interactive Discord bot, not an incoming webhook

**Context:** Notifications need an **Ignore** button, which makes Discord POST an interaction back to us. A standalone incoming webhook has no application to route button clicks to.

**Decision:** Use a Discord application/bot: the bot posts messages to a channel, and the worker exposes a signed `/interactions` endpoint. `Open listing` is a link button; `Ignore` is a component button.

**Consequences:** Heavier setup (bot token, public key, channel id, a public worker URL configured as the Interactions Endpoint), but it's the only way to support interactive Ignore. Signature verification uses WebCrypto Ed25519 — no extra dependency.

## 2026-06-30 — Dual KV sets for notify-once and ignore

**Context:** We must notify about each new role exactly once, and never again about a role the user ignored.

**Decision:** Two `JOB_STATE` keys: `seen-job-ids` (written by the workflow after posting) and `ignored-job-ids` (written by the Ignore handler). A role notifies only if matched and in neither set.

**Consequences:** Simple, transparent, and trivially testable with Miniflare KV. No D1/migrations needed for what is just two id sets.

## 2026-08-08: Direct AI binding for local-event discovery

**Context:** Secretary needs to find activities scattered across local websites near Stotfold. Flue was considered for web search and Discord integration.

**Decision:** Add `LocalEventsWorkflow` using `env.AI.run()` with Alibaba Qwen's native web search through Cloudflare AI Gateway. Validate a strict JSON event shape, date-bound and deduplicate results, then post one weekly Discord digest. Keep the existing Discord REST and interaction implementation. Do not add Flue.

**Consequences:** The feature needs no new package dependency or agent Durable Objects. AI Gateway Unified Billing and a dedicated Discord channel are required. Flue remains an option if secretary later needs conversational sessions, persistent preferences, or multiple agent tools.

Kimi was considered because it is Cloudflare-hosted, but Workers AI models do not currently receive a native web-search tool through AI Gateway. Qwen preserves native search at lower inference pricing than Claude Haiku 4.5 without adding a separate search provider.

## 2026-08-08: Separate career and local-event state

**Context:** Career roles have permanent ignore state, while local-event occurrences only need notify-once state.

**Decision:** Rename the existing `JOB_STATE` binding to `CAREERS_STATE` without changing its KV namespace id. Add a separate auto-provisioned `EVENT_STATE` namespace containing `seen-local-event-ids`.

**Consequences:** Existing ignored and seen career ids survive the Worker rename. Event state can evolve or be cleared independently.
