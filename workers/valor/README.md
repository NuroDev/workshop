# valor

Personal Valorant esports tracker that monitors VLR.gg matches and posts updates to a Discord channel, one thread per match, deployed as a [Cloudflare Worker](https://developers.cloudflare.com/workers/).

HTTP requests return 404. The worker runs entirely from [Cloudflare Workflows](https://developers.cloudflare.com/workflows/): an hourly cron-triggered `MatchDiscoveryWorkflow` that finds matches to track, and a `MatchTrackerWorkflow` per tracked match.

## Setup

```bash
pnpm install
```

Valor posts as a Discord bot. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications), add a bot, and invite it to the server. In the target text channel it needs **View Channel**, **Send Messages**, **Create Public Threads**, **Send Messages in Threads**, and **Mention @everyone, @here, and All Roles**.

Create `.env` in this directory with the bot token and the channel ID to use locally:

```ini
DISCORD_BOT_TOKEN=...
DISCORD_CHANNEL_ID=...
```

For production: `cf workers secrets update DISCORD_BOT_TOKEN` and `cf workers secrets update DISCORD_CHANNEL_ID`.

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
│   ├── discord.ts                # Components V2 message builders + bot transport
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
| `onThreadOpen`  | The scheduled start is 15 minutes away, or the match goes live first    |
| `onStart`       | The match transitions `upcoming → live` (or starts already live)        |
| `onComplete`    | The match transitions to `completed` or `forfeited` (or starts there)   |
| `onDelayed`     | An upcoming match's scheduled start is more than 30 minutes in the past |
| `onRoundUpdate` | A new round completes (cumulative round count grows between polls)      |
| `onMapComplete` | A later map becomes active, indicating the previous map has finished    |

Discord notifications use Components V2 messages with Containers and Text Displays, not embeds. `onThreadOpen` posts a "Starting Soon" message with a top-level `@here` Text Display in the channel and starts a public thread on it (auto-archived after 24 h of inactivity). Upcoming matches are checked on every slow poll, so the thread opens 10 to 15 minutes before the scheduled start; a match that goes live earlier, or is first seen live, opens its thread at that point. Every later message goes in the thread. `onStart` posts the start message there and saves its ID, and `onRoundUpdate` edits that message into a live scoreboard when the cumulative round count grows between polls; it is log-only if the start message ID is unavailable. `onMapComplete` posts a separate notification when the next map becomes active. `onComplete` posts the completion or forfeit notification; it covers the final map instead of sending another map notification. A match already finished on the first fetch posts its result straight to the channel. `onDelayed` remains log-only.

If the starting-soon message fails to post, messages fall back to the channel and the start message carries the `@here` ping instead. If only the thread request fails, messages fall back to the channel without a second ping.

Bot requests set `IS_COMPONENTS_V2` (`flags: 32768`) and explicitly restrict `allowed_mentions`. Only the starting-soon POST (or the fallback start POST) permits the `@here` ping; every other POST and all edits disable mentions.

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

- `DISCORD_BOT_TOKEN` — required secret, the bot's token
- `DISCORD_CHANNEL_ID` — required secret, the text channel that match threads start in
- `MATCH_DISCOVERY` — Workflow binding for `MatchDiscoveryWorkflow` (carries the hourly `schedules` cron)
- `MATCH_TRACKER` — Workflow binding for `MatchTrackerWorkflow`

## Testing

- **Runner**: Vite+ Test via `@cloudflare/vitest-plugin` (Miniflare)
- **HTTP mocking**: MSW via `@msw/cloudflare`. `__tests__/setup.ts` configures `onUnhandledFrame: 'bypass'`, enables the network, and resets handlers between tests.
- **Workflow tests**: use `introspectWorkflowInstance` from `cloudflare:test` and `env.MATCH_DISCOVERY.create({ id })` / `env.MATCH_TRACKER.create({ id, params })`. Use `instance.modify(m => m.disableRetryDelays())` when asserting on errored states.
- **Component lifecycle coverage**: a fully HTTP-mocked real tracker workflow parses HTML through initial live play, a round update, the second map, and completion. Sleeps and retry delays are disabled; assertions cover the single `@here` ping on the starting-soon message, the thread opened on it, every later message posted in the thread, the reused scoreboard message ID, Components V2 flags, and mention restrictions. Separate cases cover opening the thread 15 minutes before the start, opening it on an early start, and the channel fallback when the starting-soon message fails.

### Discord acceptance prerequisite

Before deploying, point the bot at a disposable Discord channel and verify on desktop and mobile: the starting-soon message pings `@here` once, the thread opens on it with the `Team A vs Team B` name, and the start message, live scoreboard edits, map completions, and the match completion or forfeit all land inside the thread. Mocked HTTP tests cannot establish Discord's server-side acceptance, permissions, or client rendering.

## License

[MIT](../../LICENSE)
