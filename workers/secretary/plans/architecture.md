# Architecture

**secretary** runs two scheduled discovery jobs and one Discord interaction endpoint.

## Surfaces

| Surface                                                   | Trigger                                         | Responsibility                                                           |
| --------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------ |
| `CareersWatchWorkflow` (`src/workflows/careers-watch.ts`) | Daily `0 9 * * *` schedule on `CAREERS_WATCH`   | Discover new Cloudflare Trust & Safety roles in London                   |
| `LocalEventsWorkflow` (`src/workflows/local-events.ts`)   | Thursday `0 9 * * 4` schedule on `LOCAL_EVENTS` | Find and announce verified activities near Stotfold for the next 14 days |
| HTTP handler (`src/router.ts`)                            | Discord `POST /interactions`                    | Verify and handle career **Ignore** buttons                              |

`src/index.ts` exports both Workflow classes plus the Hono `fetch` handler.

## Careers discovery

Cloudflare's client-rendered careers page is backed by Greenhouse's public JSON API:

```text
GET https://boards-api.greenhouse.io/v1/boards/cloudflare/jobs?content=true
```

`src/lib/greenhouse.ts` fetches and validates the response. `src/lib/filter.ts` matches a normalized department containing `trust & safety` and an office containing `london`.

`CAREERS_STATE` reuses the original KV namespace id:

- `seen-job-ids`: roles already announced.
- `ignored-job-ids`: roles excluded through the Discord button.

`CareersWatchWorkflow` runs four retryable steps: `fetch-and-filter`, `select-new`, `notify`, and `save-seen`.

## Local-event discovery

`src/lib/local-events.ts` calls `env.AI.run('alibaba/qwen3.5-397b-a17b', ...)` through the `default` Cloudflare AI Gateway. The request enables Alibaba's native web search with `enable_search: true` and prompts for:

- Approximate location `Stotfold, Bedfordshire`, country `GB`, timezone `Europe/London`.
- A maximum of six searches.
- A date window from the run date through 14 days later.
- A prompt requiring a verified source URL, date, location, and concise description.
- At most ten results.

The response is parsed as a strict Zod schema. Code rejects dates outside the window, canonicalizes source URLs, removes tracking parameters, deduplicates results by occurrence date plus canonical URL, and orders them by date.

`EVENT_STATE` stores `seen-local-event-ids`. The separate namespace keeps the event lifecycle independent from career state.

`LocalEventsWorkflow` runs four retryable steps: `search-local-events`, `select-new-events`, `notify-local-events`, and `save-seen-events`. New events are sent as one Discord digest with one embed per event.

## Discord

`src/lib/discord.ts` posts through Discord REST as the bot:

- Career messages go to `DISCORD_CAREERS_CHANNEL_ID` and include **Open listing** and **Ignore** buttons.
- Local-event digests go to `DISCORD_EVENTS_CHANNEL_ID`.

`POST /interactions` validates signature headers with Zod, verifies `timestamp + rawBody` with WebCrypto Ed25519, and returns JSON for every response. The **Ignore** handler records the role id and returns an updated grey embed without buttons.

## Bindings

- `AI`: Workers AI and AI Gateway binding.
- `CAREERS_STATE`: existing careers KV namespace.
- `EVENT_STATE`: auto-provisioned local-event KV namespace.
- `CAREERS_WATCH`: `CareersWatchWorkflow` with the daily schedule.
- `LOCAL_EVENTS`: `LocalEventsWorkflow` with the Thursday schedule.
- `DISCORD_BOT_TOKEN`: required secret.
- `DISCORD_CAREERS_CHANNEL_ID`, `DISCORD_EVENTS_CHANNEL_ID`, `DISCORD_PUBLIC_KEY`: non-secret variables.

The `workers.dev` route stays enabled because Discord sends interactions to `https://secretary.<subdomain>.workers.dev/interactions`.
