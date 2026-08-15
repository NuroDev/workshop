# Architecture

**secretary** watches Cloudflare's open roles and posts a Discord notification when a new role appears that is both in the **Trust & Safety** department and based in **London**. Each notification is an interactive message with **Open listing** and **Ignore** buttons; Ignore permanently excludes that role.

## Two surfaces

| Surface                                                   | Trigger                                                        | Responsibility                                                     |
| --------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------ |
| `CareersWatchWorkflow` (`src/workflows/careers-watch.ts`) | Cron `schedules: ["0 9 * * *"]` on the `CAREERS_WATCH` binding | Discover new matching roles, post them to Discord                  |
| HTTP handler (`src/router.ts`, Hono)                      | Discord POST to `/interactions`                                | Handle the `Ignore` button: persist an exclusion, edit the message |

`src/index.ts` exports the workflow class (for the binding) and a `fetch` handler delegating to the Hono app. There is no other route.

## Data source

Cloudflare's careers page renders roles client-side, so the static HTML has no data. It is backed by **Greenhouse's public JSON API** — we read that directly instead of scraping or running a browser:

```
GET https://boards-api.greenhouse.io/v1/boards/cloudflare/jobs?content=true
```

`src/lib/greenhouse.ts` defines the zod schema (single source of truth, `GreenhouseJob` derived via `z.infer`) and `fetchCloudflareJobs()` (fetch + validate via `@result/fetch`'s `safeFetch`, returning a `Result`).

## Filter

`src/lib/filter.ts` — `matchesTrustSafetyLondon(job)`:

- **Trust & Safety**: a `departments[].name` whose normalized form contains `trust & safety` (covers `Legal, Policy, Trust & Safety`).
- **London**: an `offices[].name` containing `london`.
- `normalize()` lowercases, maps the word `and` → `&`, and collapses whitespace, so `Trust and Safety` ≡ `Trust & Safety`.

## State (`CAREERS_STATE` KV)

`src/lib/state.ts` manages two JSON-array keys:

- `seen-job-ids` — every role already notified about → **notify-once**. Written by the workflow's `save-seen` step.
- `ignored-job-ids` — roles the user pressed **Ignore** on → permanent exclusion. Written by the interactions handler.

A role is notified only when it matches **and** its id is in neither set.

## Workflow steps (`CareersWatchWorkflow.run`)

1. `fetch-and-filter` — fetch Greenhouse, keep matches, project to the serializable `JobNotification` shape (`toJobNotification`). Throws on fetch/validation error so the step retries.
2. `select-new` — load both KV sets, drop seen/ignored ids.
3. `notify` — `postJobMessage` per new role (skipped when none).
4. `save-seen` — union the new ids into `seen-job-ids`.

Step returns cross a JSON boundary, so only plain values are passed.

## Discord (`src/lib/discord.ts`)

- `postJobMessage(env, job)` — `POST /channels/{DISCORD_CAREERS_CHANNEL_ID}/messages` as the bot (`Authorization: Bot …`) with an embed + action row (`Open listing` link button, `Ignore` danger button `custom_id: ignore:<jobId>`). Failures are logged, not thrown (avoids double-posting on retry).
- `buildIgnoredResponse(interaction)` — the `UPDATE_MESSAGE` (type 7) response: greys the embed, marks it `🚫 Ignored`, removes the buttons.

## Interaction request handling (`src/router.ts`, `src/lib/verify.ts`)

The `POST /interactions` route validates the two signature headers (`X-Signature-Ed25519`, `X-Signature-Timestamp`) up front with `@hono/zod-validator` (`zValidator('header', …)`); a missing/malformed header short-circuits to a `401` before the handler runs. `verifyDiscordSignature()` then verifies the signature over the raw body using **Ed25519 via WebCrypto** (`crypto.subtle`), which the Workers runtime supports natively — no signing library. The verified body is then parsed with `DiscordInteractionSchema.parse(...)` (`src/lib/discord.ts`, `DiscordInteraction` derived via `z.infer`) rather than cast — `type` stays a plain `number` (not narrowed to `INTERACTION_TYPE`) so interaction types this worker doesn't handle still parse and reach the existing "unhandled interaction" `400`.

**The route only ever returns JSON** — success responses (Discord interaction payloads) and error responses (`{ error }` with a `401`/`400`) alike, so the content type is consistent.

## Bindings

- `DISCORD_BOT_TOKEN` — required secret; posts messages.
- `DISCORD_PUBLIC_KEY`, `DISCORD_CAREERS_CHANNEL_ID` — non-secret `vars`.
- `CAREERS_STATE` — KV namespace for the seen/ignored sets.
- `CAREERS_WATCH` — Workflow binding for `CareersWatchWorkflow`; carries the daily cron.

## Discord application setup

See [README](../README.md). In short: create a Discord application + bot, copy the public key + bot token, invite the bot to the server, deploy the worker, then set the app's **Interactions Endpoint URL** to `https://secretary.<subdomain>.workers.dev/interactions`.
