# CLAUDE.md

**cf-careers-announcer** is a Cloudflare Worker that watches Cloudflare's open roles (via the Greenhouse board API) and posts an interactive Discord notification when a **new** role appears in the **Trust & Safety** department based in **London**. Each notification has **Open listing** and **Ignore** buttons; Ignore permanently excludes the role.

## Critical rules

- **Two surfaces, one worker**: a cron `JobWatchWorkflow` (daily `0 9 * * *` via `schedules` on the `JOB_WATCH` binding) does discovery; a Hono `fetch` handler at `POST /interactions` handles the Discord `Ignore` button. `src/index.ts` exports the workflow class **and** the `fetch` handler — keep both.
- **Data comes from Greenhouse JSON, not the careers HTML** (`boards-api.greenhouse.io/v1/boards/cloudflare/jobs?content=true`). The page is client-rendered; do not try to DOM-scrape it.
- **`step.do()` returns are JSON-serialized** — pass plain arrays/objects across step boundaries, never a `Set`.
- **Two KV keys** in `JOB_STATE`: `seen-job-ids` (notify-once, written by the workflow) and `ignored-job-ids` (written by the interactions handler). A role notifies only if matched and in neither.
- **Interactions must be signature-verified** — `src/router.ts` validates the signature headers with `@hono/zod-validator`, then `verifyDiscordSignature` (WebCrypto Ed25519) checks `timestamp + rawBody`; missing/invalid → 401. Read the raw body before parsing.
- **The `/interactions` route returns JSON only** — both interaction payloads and `{ error }` responses. Keep it that way; don't mix in `c.text(...)`.
- **Discord posts go through the bot** (`Authorization: Bot …`), not a webhook — interactive buttons require an application.
- **Filter constants** (`trust & safety`, `london`) live in `src/lib/filter.ts`.
- **Use relative imports in tests**; only `~` → `src` is aliased for vitest. Run `check` / `format` / `lint` from the monorepo **root**.
- **`JOB_STATE` id and the Discord vars/secret are placeholders** in `wrangler.jsonc` — fill them in before deploying (see README).

## Commands

| Command           | Description                                      |
| ----------------- | ------------------------------------------------ |
| `pnpm cf-typegen` | Regenerate `worker-configuration.d.ts`           |
| `pnpm deploy`     | Deploy to Cloudflare                             |
| `pnpm dev`        | Local dev with `wrangler dev`                    |
| `pnpm test`       | Run vitest once                                  |
| `pnpm typecheck`  | Type-check via `tsc` (tsconfig + tests tsconfig) |

Trigger a discovery run locally (with `wrangler dev` running):

```sh
wrangler workflows trigger cf-careers-announcer-job-watch
```

## Plans

- [Architecture](./plans/architecture.md) — surfaces, data source, filter, state, workflow steps, Discord, bindings.
- [Roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions.
- [Testing](./plans/testing.md) — Vitest + Miniflare, MSW, Ed25519 signing, KV isolation.
- [Decisions](./plans/decisions.md) — architectural decisions log.

For workshop-wide conventions, see [../../plans/style-guide.md](../../plans/style-guide.md) and [../../plans/toolchain.md](../../plans/toolchain.md).
