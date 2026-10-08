# valor

Personal Valorant esports tracker that monitors VLR.gg matches and posts updates to a Discord channel, deployed as a [Cloudflare Worker](https://developers.cloudflare.com/workers/).

HTTP requests return 404. The worker runs entirely from [Cloudflare Workflows](https://developers.cloudflare.com/workflows/): an hourly cron-triggered `MatchDiscoveryWorkflow` that finds matches to track, and a `MatchTrackerWorkflow` per tracked match.

## Setup

```bash
pnpm install
```

Create `.env` in this directory with the Discord webhook URL and bot token to use locally:

```ini
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
DISCORD_BOT_TOKEN=...
```

For production, set both with `cf workers secrets update DISCORD_WEBHOOK_URL` and `cf workers secrets update DISCORD_BOT_TOKEN`.

Use a webhook in a server text or announcement channel, not a forum/media channel or an existing thread. Invite the bot to the same server and grant it **View Channel**, **Read Message History**, **Send Messages**, and **Create Public Threads** in that channel. The bot token is used only to create a thread from the webhook's summary message; all messages and edits still use the webhook. The channel ID is discovered from the summary message, so no separate channel configuration is needed.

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

`MatchTrackerWorkflow` (`src/workflows/match-tracker.ts`) polls a single match through its lifecycle. Discord notifications use Components V2 messages with Containers and Text Displays, not embeds:

1. When a match starts, post one **Match Summary** in the channel with the single `@here` ping. Keep event details/logo, format, schedule, patch, vetoes, compact map statuses, series score, and match/stream links here.
2. Create a public/announcement thread from that summary, named for the two teams.
3. Post one persistent message per planned map into the thread, in numerical order. The advertised `bestOf` supplies TBD placeholders when map panels are missing; without it, use only observed slots. Later deciding maps are labeled `if needed`.
4. Reconcile each snapshot by editing the existing summary/map messages only when displayed data changes. This includes corrected scores, resolved map names, late player stats, and multiple maps advancing between polls, even without a new round. Retain previously seen maps when a poll omits them.
5. On completion, finalize every map message, including the last map, then append one **Match Complete** final score/summary to the thread. Unused maps become **Not Played**, never fictitious 0-0 results. Forfeits and mid-series cancellations label unfinished played maps **Interrupted** and append the corresponding terminal summary.

A tracker attaching mid-series immediately renders the current state. Initially completed/forfeited matches get the same layout without a ping; initially cancelled matches remain log-only. Delayed upcoming matches also remain log-only. Map completion uses round-score evidence (including a two-round lead in overtime), later-map progression, and the terminal series state; simply reaching 13 is not enough.

Webhook requests set `IS_COMPONENTS_V2` (`flags: 32768`), include `with_components=true`, and explicitly restrict `allowed_mentions`. Only the start POST permits the `@here` ping; subsequent POSTs and all edits disable mentions. Edits send `content: null` and `embeds: null` to convert legacy embed messages from in-flight workflows. This conversion is permanent: Discord does not allow removing the Components V2 flag or returning that message to content/embeds.

Each creation/edit has a separate deterministic Workflow step with bounded exponential retries. Failed delivery does not advance the stored message state. Thread requests use the saved `thread_id` for both POSTs and PATCHes; the parent summary stays in the channel. Thread creation can recover an existing thread after a lost response. Cached render and creation results reconstruct message IDs and comparisons on replay. A successful webhook POST with a lost response can still duplicate a message; cross-instance deduplication is not provided. Deploy this changed step layout using Cloudflare Workflow versioning rather than assuming existing running instances or historical messages will migrate.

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

- `DISCORD_WEBHOOK_URL` — required secret
- `DISCORD_BOT_TOKEN` — required secret for message-based thread creation
- `MATCH_DISCOVERY` — Workflow binding for `MatchDiscoveryWorkflow` (carries the hourly `schedules` cron)
- `MATCH_TRACKER` — Workflow binding for `MatchTrackerWorkflow`

## Testing

- **Runner**: Vite+ Test via `@cloudflare/vitest-plugin` (Miniflare)
- **HTTP mocking**: MSW via `@msw/cloudflare`. `__tests__/setup.ts` configures `onUnhandledFrame: 'bypass'`, enables the network, and resets handlers between tests.
- **Workflow tests**: use `introspectWorkflowInstance` from `cloudflare:test` and `env.MATCH_DISCOVERY.create({ id })` / `env.MATCH_TRACKER.create({ id, params })`. Use `instance.modify(m => m.disableRetryDelays())` when asserting on errored states.
- **Component lifecycle coverage**: HTTP-mocked real tracker workflows cover parent/thread ordering, map placeholders and message IDs, terminal map updates before the final POST, metadata/score/player corrections, omitted maps, cancellation, replayed creation results, and delivery retries. Sleeps and retry delays are disabled. Utility tests cover overtime, slot derivation, Components V2 limits/escaping, thread authentication, mention restrictions, and legacy-clearing edits.

### Discord acceptance prerequisite

Before deploying, use a webhook and bot in a disposable Discord text channel to verify desktop and mobile rendering, including missing-logo layouts and link buttons. Confirm the summary is the only channel POST, the thread is attached to it, maps appear in order and update in place, unused deciding maps become Not Played, and the final score appears last in the thread. Confirm only the initial live summary pings `@here`, all map edits target the thread, and legacy embed edits clear content/embeds and remain Components V2. Mocked HTTP tests cannot establish Discord's server-side acceptance or client rendering.

## License

[MIT](../../LICENSE)
