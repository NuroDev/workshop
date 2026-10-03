# valor

Personal Valorant esports tracker that monitors VLR.gg matches and posts updates to a Discord channel, deployed as a [Cloudflare Worker](https://developers.cloudflare.com/workers/).

This is **not** an HTTP API — there are no routes and no fetch handler. The worker runs entirely from [Cloudflare Workflows](https://developers.cloudflare.com/workflows/): an hourly cron-triggered `MatchDiscoveryWorkflow` that finds matches to track, and a `MatchTrackerWorkflow` per tracked match.

## Setup

```bash
pnpm install
```

Create `.env` in this directory with the Discord webhook URL to use locally:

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
│   ├── discord.ts                # Embed builders + webhook sender
│   ├── match-tracker-helpers.ts  # Stale detection, sleep helpers, round counting
│   └── matches.ts                # Discovery building blocks (fetch / select / dispatch)
├── workflows/
│   ├── match-discovery.ts        # `MatchDiscoveryWorkflow` — hourly cron-triggered discovery
│   └── match-tracker.ts          # `MatchTrackerWorkflow` — per-match polling state machine
└── index.ts                      # Workflow class exports + empty default handler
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
| `onComplete`    | The match transitions to `completed`                                    |
| `onDelayed`     | An upcoming match's scheduled start is more than 30 minutes in the past |
| `onRoundUpdate` | A new round completes (cumulative round count grows between polls)      |

Each transition fires at most once per instance (round updates fire per round). `onStart`/`onComplete` post Discord embeds inline (start includes an `@here` ping); `onDelayed`/`onRoundUpdate` are currently **log-only**, pending dedicated embeds.

Key behaviors:

- **Polling**: 15 s default interval, 6 h max lifetime → up to 1 440 iterations per match.
- **Smart upcoming sleep**: if the match is scheduled in the future, the workflow sleeps until the start time rather than busy-polling.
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
- `MATCH_DISCOVERY` — Workflow binding for `MatchDiscoveryWorkflow` (carries the hourly `schedules` cron)
- `MATCH_TRACKER` — Workflow binding for `MatchTrackerWorkflow`

## Testing

- **Runner**: Vite+ Test via `@cloudflare/vitest-plugin` (Miniflare)
- **HTTP mocking**: MSW via `@msw/cloudflare`. `__tests__/setup.ts` configures `onUnhandledFrame: 'bypass'`, enables the network, and resets handlers between tests.
- **Workflow tests**: use `introspectWorkflowInstance` from `cloudflare:test` and `env.MATCH_DISCOVERY.create({ id })` / `env.MATCH_TRACKER.create({ id, params })`. Use `instance.modify(m => m.disableRetryDelays())` when asserting on errored states.

## License

[MIT](../../LICENSE)
