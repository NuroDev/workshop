# valor

Personal Valorant esports tracker that monitors VLR.gg matches and posts updates to a Discord forum channel, one thread per match, deployed as a [Cloudflare Worker](https://developers.cloudflare.com/workers/).

HTTP requests return 404. The worker runs entirely from [Cloudflare Workflows](https://developers.cloudflare.com/workflows/): an hourly cron-triggered `MatchDiscoveryWorkflow` that finds matches to track, and a `MatchTrackerWorkflow` per tracked match.

## Setup

```bash
pnpm install
```

Create `.env` in this directory with the Discord webhook URL to use locally. The webhook must belong to a forum channel, because the tracker creates a thread per match:

```ini
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
```

For production: `cf workers secrets update DISCORD_WEBHOOK_URL`.

## Commands

| Command           | Action                                                                |
| :---------------- | :-------------------------------------------------------------------- |
| `pnpm build`      | Bundle the Worker with Vite and the Cloudflare plugin                 |
| `pnpm cf-typegen` | Regenerate `.cloudflare/types/index.d.ts` from `cloudflare.config.ts` |
| `pnpm deploy`     | Deploy to Cloudflare Workers via cf                                   |
| `pnpm dev`        | Local dev with `pnpm dev` (see below)                                 |
| `pnpm preview`    | Preview the built Worker locally with `vite preview`                  |
| `pnpm test`       | Run vitest once                                                       |
| `pnpm test:watch` | Run vitest in watch mode                                              |
| `pnpm typecheck`  | Type-check via `tsc` (TypeScript native compiler)                     |

Run `pnpm check`, `pnpm format`, and `pnpm lint` from the **monorepo root**.

### Triggering discovery locally

Discovery is a cron-scheduled Workflow, not a `scheduled` handler. With `pnpm dev` running, kick off a run manually with:

```sh
cf workflows trigger valor-match-discovery
```

Inspect runs with `cf workflows instances list valor-match-discovery`.

## Project Structure

```text
src/
├── utils/
│   ├── discord.ts                # Components V2 message builders + webhook transport
│   ├── match-tracker-helpers.ts  # Stale detection, sleep helpers, round counting
│   └── matches.ts                # Discovery building blocks (fetch / select / dispatch)
├── workflows/
│   ├── match-discovery.ts        # `MatchDiscoveryWorkflow` — hourly cron-triggered discovery
│   └── match-tracker.ts          # `MatchTrackerWorkflow` — per-match polling state machine
└── index.ts                      # Workflow class exports + 404 fetch handler
```

## Architecture

### Discovery flow

```
cron schedule (0 * * * *) on the MATCH_DISCOVERY binding
  → a new MatchDiscoveryWorkflow instance is created automatically
  → step 'fetch-event-names'  — fetch /events?tier=vct, build allowed event-name list
  → step 'select-matches'     — fetch /matches, parse + filter by team validity, status, event
  → step 'dispatch-trackers'  — env.MATCH_TRACKER.createBatch(...) dispatches trackers
```

Each step retries independently, so a transient VLR.gg outage no longer drops the whole hourly run.

The default tier is **VCT only** — Challengers (VCL), Game Changers, T3, etc. are excluded by filtering against the events list. Pass `{ tier: null }` to dispatch any live/upcoming match regardless of tier.

### Workflow state machine

`MatchTrackerWorkflow` (`src/workflows/match-tracker.ts`) polls a single match through its lifecycle and acts on each transition:

| Hook            | Fires when                                                              |
| :-------------- | :---------------------------------------------------------------------- |
| `onStart`       | The match transitions `upcoming → live` (or starts already live)        |
| `onComplete`    | The match transitions to `completed` or `forfeited` (or starts there)   |
| `onDelayed`     | An upcoming match's scheduled start is more than 30 minutes in the past |
| `onRoundUpdate` | A new round completes (cumulative round count grows between polls)      |
| `onMapComplete` | A later map becomes active, indicating the previous map has finished    |

Each match gets one thread in the webhook's forum channel. The first post for a match (normally `onStart`) sends `thread_name` (teams, event, and stage, cut to 100 characters) to create the thread, and the hook step's cached result keeps the returned thread id, so replays and retries post into the same thread with `?thread_id=` instead of creating another. Instances started before threads existed cached only a channel message id for `onStart`; they skip scoreboard edits of that old message and their next post opens the match thread.

Discord notifications use Components V2 messages with Containers and Text Displays, not embeds. `onStart` posts once with a top-level `@here` Text Display and saves the returned message ID. `onRoundUpdate` edits that same message into a live scoreboard when the cumulative round count grows between polls; it is log-only if the start message ID is unavailable. `onMapComplete` posts a separate, non-pinging notification when the next map becomes active. `onComplete` posts a separate, non-pinging completion or forfeit notification; it covers the final map instead of sending another map notification. `onDelayed` remains log-only.

Webhook requests set `IS_COMPONENTS_V2` (`flags: 32768`), include `with_components=true`, and explicitly restrict `allowed_mentions`. Only the start POST permits the `@here` ping; subsequent POSTs and all edits disable mentions. Edits send `content: null` and `embeds: null` to convert legacy embed messages from in-flight workflows. This conversion is permanent: Discord does not allow removing the Components V2 flag or returning that message to content/embeds.

Key behaviors:

- **Polling**: 30 s default interval, 6 h max lifetime → up to 720 iterations per match.
- **Smart upcoming sleep**: for starts more than 30 minutes away, sleep until 30 minutes before the scheduled start, then slow-poll every 5 minutes to catch early starts. Recently passed starts are polled immediately.
- **Stale detection**: a `live` match still showing as such >24 h after its scheduled start exits with `status: 'stale'`.
- **Soft fetch**: in-loop fetch failures are swallowed and counted; after 5 consecutive nulls the workflow exits with `status: 'max_poll_overrun'`.

### VLR.gg quirk

The `data-utc-ts` attribute on match pages is **mislabeled** — it actually contains US Eastern time, not UTC. The parser handles this; logs and `step.sleepUntil` use true UTC.

## Internal Dependencies

- `@vlr-gg/parser` — HTML parser for VLR.gg pages
- `@vlr-gg/vlr-client` — typed HTTP client for VLR.gg endpoints

## Cloudflare Bindings

Defined in `cloudflare.config.ts`:

- `DISCORD_WEBHOOK_URL` — required secret; a forum channel webhook
- `MATCH_DISCOVERY` — Workflow binding for `MatchDiscoveryWorkflow` (carries the hourly `schedules` cron)
- `MATCH_TRACKER` — Workflow binding for `MatchTrackerWorkflow`

## Testing

- **Runner**: Vite+ Test via `@cloudflare/vitest-plugin` (Miniflare)
- **HTTP mocking**: MSW via `@msw/cloudflare`. `__tests__/setup.ts` configures `onUnhandledFrame: 'bypass'`, enables the network, and resets handlers between tests.
- **Workflow tests**: use `introspectWorkflowInstance` from `cloudflare:test` and `env.MATCH_DISCOVERY.create({ id })` / `env.MATCH_TRACKER.create({ id, params })`. Use `instance.modify(m => m.disableRetryDelays())` when asserting on errored states.
- **Component lifecycle coverage**: a fully HTTP-mocked real tracker workflow parses HTML through initial live play, a round update, the second map, and completion. Sleeps and retry delays are disabled; assertions cover the single start ping, reused message ID, map/completion notifications, Components V2 flags, mention restrictions, and legacy-clearing edits.

### Discord acceptance prerequisite

Before deploying the Components V2 migration, use a webhook in a disposable Discord channel to verify desktop and mobile rendering of start, live scoreboard, map completion, match completion, and forfeit messages, including missing-logo layouts and link buttons. Confirm that only the start notification pings `@here`, later rounds edit the same message, and converting an existing legacy embed message clears its content/embeds and remains Components V2. Mocked HTTP tests cannot establish Discord's server-side acceptance or client rendering.

## License

[MIT](../../LICENSE)
