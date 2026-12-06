# valor

Personal Valorant esports tracker that monitors VLR.gg matches and posts updates to a Discord forum channel, one thread per match, deployed as a [Cloudflare Worker](https://developers.cloudflare.com/workers/).

HTTP requests return 404. The worker runs entirely from [Cloudflare Workflows](https://developers.cloudflare.com/workflows/): an hourly cron-triggered `MatchDiscoveryWorkflow` that finds matches to track, and a `MatchTrackerWorkflow` per tracked match.

## Setup

```bash
pnpm install
```

Create `.env` in this directory with a Discord bot token and the ID of the forum channel it posts to. The tracker creates a thread per match, so the channel must be a forum:

```ini
DISCORD_BOT_TOKEN=...
DISCORD_CHANNEL_ID=...
```

For production: `cf workers secrets update DISCORD_BOT_TOKEN` and `cf workers secrets update DISCORD_CHANNEL_ID`.

The bot needs View Channel, Send Messages, Send Messages in Threads, Create Public Threads, Manage Threads, and Mention @everyone, @here, and All Roles in the forum.

## Commands

| Command           | Action                                                                |
| :---------------- | :-------------------------------------------------------------------- |
| `pnpm build`      | Bundle the Worker with Vite and the Cloudflare plugin                 |
| `pnpm cf-typegen` | Regenerate `.cloudflare/types/index.d.ts` from `cloudflare.config.ts` |
| `pnpm deploy`     | Deploy to Cloudflare Workers via cf                                   |
| `pnpm dev`        | Start the local dev server with `vp dev` (see below)                  |
| `pnpm preview`    | Preview the built Worker locally with `vp preview`                    |
| `pnpm test`       | Run vitest once                                                       |
| `pnpm test:watch` | Run vitest in watch mode                                              |
| `pnpm typecheck`  | Type-check via `tsc` (TypeScript native compiler)                     |

Run `pnpm check`, `pnpm format`, and `pnpm lint` from the monorepo root.

### Triggering discovery locally

Discovery is a cron-scheduled Workflow, not a `scheduled` handler. With `pnpm dev` running, start a run manually with:

```sh
cf workflows trigger valor-match-discovery
```

Inspect runs with `cf workflows instances list valor-match-discovery`.

## Project structure

```text
src/
├── utils/
│   ├── discord.ts                # Components V2 message builders, thread tags + bot transport
│   ├── match-tracker-helpers.ts  # Stale detection, sleep helpers, round counting
│   └── matches.ts                # Discovery building blocks (fetch / select / dispatch)
├── workflows/
│   ├── match-discovery.workflow.ts  # `MatchDiscoveryWorkflow` — hourly cron-triggered discovery
│   └── match-tracker.workflow.ts    # `MatchTrackerWorkflow` — per-match polling state machine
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

The default tier is **VCT only**. Filtering against the events list excludes Challengers (VCL), Game Changers, T3, and other tiers. Pass `{ tier: null }` to dispatch any live/upcoming match regardless of tier.

### Workflow state machine

`MatchTrackerWorkflow` (`src/workflows/match-tracker.workflow.ts`) polls a single match through its lifecycle and acts on each transition:

| Hook            | Fires when                                                              |
| :-------------- | :---------------------------------------------------------------------- |
| `onStart`       | The match transitions `upcoming → live` (or starts already live)        |
| `onComplete`    | The match transitions to `completed` or `forfeited` (or starts there)   |
| `onDelayed`     | An upcoming match's scheduled start is more than 30 minutes in the past |
| `onRoundUpdate` | A new round completes (cumulative round count grows between polls)      |
| `onMapComplete` | A later map becomes active, indicating the previous map has finished    |

Each match gets one thread in the `DISCORD_CHANNEL_ID` forum. The first post for a match (normally `onStart`) creates the thread (`POST /channels/{forum}/threads`) named after the teams, event, and stage (cut to 100 characters). The hook step's cached result keeps the returned thread id, so replays and retries post into the same thread instead of creating another. Instances started before threads existed cached only a channel message id for `onStart`; they skip scoreboard edits of that old message and their next post opens the match thread.

Threads are tagged by name from the forum's `available_tags`: region (Americas, EMEA, Pacific, China, or International for Masters and Champions), event type (Kickoff, Stage, Masters, Champions), the tier discovery passed (VCT), and a status (Live, then Completed or Forfeited). `onComplete` retags the thread and archives it in its own `hook-archive-*` step; the thread is not locked, so a reply reopens it. Tags the forum doesn't have are skipped.

Discord notifications use Components V2 messages with Containers and Text Displays, not embeds. `onStart` posts once with a top-level `@here` Text Display and saves the returned message ID. `onRoundUpdate` edits that same message into a live scoreboard when the cumulative round count grows between polls; it is log-only if the start message ID is unavailable. `onMapComplete` posts a separate, non-pinging notification when the next map becomes active. `onComplete` posts a separate, non-pinging completion or forfeit notification; it covers the final map instead of sending another map notification. `onDelayed` remains log-only.

Bot requests set `IS_COMPONENTS_V2` (`flags: 32768`) and explicitly restrict `allowed_mentions`. Only the start post permits the `@here` ping; subsequent posts and all edits disable mentions.

Key behaviors:

- **Fast polling**: 30 s default interval, up to 720 iterations per match (six hours of 30 s sleeps). Waiting for a scheduled start can add time.
- **Smart upcoming sleep**: for starts more than 30 minutes away, sleep until 30 minutes before the scheduled start, then slow-poll every 5 minutes to catch early starts. Starts up to 30 minutes past are polled every 30 s.
- **Stale detection**: a fresh `live` response more than 24 hours past its scheduled start ends fast polling. The fetch step saves the stale decision, so a replay after a postponement doesn't re-evaluate an earlier response against the new time. Earlier fetch steps that don't contain the decision can still replay.
- **Discord retries**: each Discord write runs as its own step with 3 retries. A post into a thread sends a nonce with `enforce_nonce`, so a retry after a post that landed returns the first message. Thread creation has no nonce, so it first reuses an active forum thread with the same name created in the last 10 minutes. A 4xx answer other than 429 is not retried. A write that still fails is logged and skipped, so the tracker keeps going.
- **Result rechecks**: when fast polling ends because of staleness, the iteration cap, or five consecutive fetch failures, a tracker with a thread checks VLR every 30 minutes for up to 48 more hours. A confirmed result posts and archives normally. If VLR cancels the match or no result arrives by the deadline, the tracker archives the thread without a status tag. It doesn't label an unconfirmed result Completed or Forfeited.

### VLR.gg quirk

The `data-utc-ts` attribute on match pages is **mislabeled**. It contains US Eastern time, not UTC. The parser handles this; logs and `step.sleepUntil` use true UTC.

## Internal dependencies

- `@result/fetch`: non-throwing `fetch` for Discord requests
- `@vlr-gg/parser`: HTML parser for VLR.gg pages
- `@vlr-gg/vlr-client`: typed HTTP client for VLR.gg endpoints

## Cloudflare bindings

Defined in `cloudflare.config.ts`:

- `DISCORD_BOT_TOKEN`: required secret; the bot that posts match threads
- `DISCORD_CHANNEL_ID`: required secret; the forum channel that holds the threads
- `MATCH_DISCOVERY`: Workflow binding for `MatchDiscoveryWorkflow` (carries the hourly `schedules` cron)
- `MATCH_TRACKER`: Workflow binding for `MatchTrackerWorkflow`

## Testing

- **Runner**: Vite+ Test via `@cloudflare/vitest-plugin` (Miniflare)
- **HTTP mocking**: MSW via `@msw/cloudflare`. `__tests__/setup.ts` configures `onUnhandledFrame: 'bypass'`, enables the network, and resets handlers between tests.
- **Workflow tests**: use `introspectWorkflowInstance` from `cloudflare:test` and `env.MATCH_DISCOVERY.create({ id })` / `env.MATCH_TRACKER.create({ id, params })`. Use `instance.modify(m => m.disableRetryDelays())` when asserting on errored states.
- **Component lifecycle coverage**: a fully HTTP-mocked real tracker workflow parses HTML through initial live play, a round update, the second map, and completion. Sleeps and retry delays are disabled; assertions cover the single start ping, reused message ID, map/completion notifications, Components V2 flags, mention restrictions, thread creation and reuse, tags, and archiving.

### Discord acceptance prerequisite

Before deploying Discord changes, use the bot in a disposable forum channel to verify desktop and mobile rendering of start, live scoreboard, map completion, match completion, and forfeit messages, including missing-logo layouts and link buttons. Confirm that only the start notification pings `@here`, later rounds edit the same message, and finished matches are retagged and archived. Mocked HTTP tests cannot establish Discord's server-side acceptance or client rendering.

## License

MIT
