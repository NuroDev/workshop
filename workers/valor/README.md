# valor

Personal Valorant esports tracker that monitors VLR.gg matches and posts updates to a Discord channel, deployed as a [Cloudflare Worker](https://developers.cloudflare.com/workers/).

This is **not** an HTTP API — there are no routes and no fetch handler. The worker runs entirely from a scheduled cron and a [Cloudflare Workflow](https://developers.cloudflare.com/workflows/) per tracked match.

## Setup

```bash
bun install
```

Create `.env` in this directory with the Discord webhook URL to use locally:

```ini
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
```

For production: `wrangler secret put DISCORD_WEBHOOK_URL`.

## Commands

| Command              | Action                                                       |
| :------------------- | :----------------------------------------------------------- |
| `bun run cf-typegen` | Regenerate `worker-configuration.d.ts` from `wrangler.jsonc` |
| `bun run deploy`     | Deploy to Cloudflare Workers via wrangler                    |
| `bun run dev`        | Local dev with `wrangler dev --test-scheduled` (see below)   |
| `bun run test`       | Run vitest once                                              |
| `bun run test:watch` | Run vitest in watch mode                                     |
| `bun run typecheck`  | Type-check via `tsgo` (TypeScript native compiler)           |

Run `bun run check`, `bun run format`, and `bun run lint` from the **monorepo root**.

### Triggering the cron locally

`wrangler dev --test-scheduled` exposes a `/cdn-cgi/handler/scheduled` endpoint. Fire the hourly task manually with:

```sh
curl "http://localhost:8787/cdn-cgi/handler/scheduled?cron=0+*+*+*+*"
```

The `cron` query param must match a registered schedule string exactly.

## Project Structure

```text
src/
├── utils/
│   ├── discord.ts                # Embed builders + webhook sender
│   ├── match-tracker.ts          # `defineMatchTracker` workflow factory
│   ├── match-tracker-helpers.ts  # Stale detection, sleep helpers, round counting
│   └── matches.ts                # `scheduleMatches` — discovers VCT matches to track
├── index.ts                      # Workflow class export + scheduled handler
└── scheduled.ts                  # Cron router via `ScheduleController`
```

## Architecture

### Scheduled flow

```
cron (0 * * * *)
  → ScheduleController dispatches the matching task
  → scheduleMatches({ tier: 'vct', limit: 3 })
      → fetch /events?tier=vct       — build allowed event-name set
      → fetch /matches               — parse + filter by team validity, status, event
      → env.MATCH_TRACKER.createBatch(...)  — dispatches workflows
```

The default tier is **VCT only** — Challengers (VCL), Game Changers, T3, etc. are excluded by filtering against the events list. Pass `{ tier: null }` to dispatch any live/upcoming match regardless of tier.

### Workflow state machine

`MatchTrackerWorkflow` (built by `defineMatchTracker`) polls a single match through its lifecycle and fires lifecycle hooks on transitions:

| Hook            | Fires when                                                              |
| :-------------- | :---------------------------------------------------------------------- |
| `onStart`       | The match transitions `upcoming → live` (or starts already live)        |
| `onComplete`    | The match transitions to `completed`                                    |
| `onDelayed`     | An upcoming match's scheduled start is more than 30 minutes in the past |
| `onRoundUpdate` | A new round completes (cumulative round count grows between polls)      |

Each hook except `onRoundUpdate` fires at most once per workflow instance. Discord embeds are wired in `src/index.ts` — `onStart` includes an `@here` ping; `onComplete` does not.

Key behaviors:

- **Polling**: 15 s default interval, 6 h max lifetime → up to 1 440 iterations per match.
- **Smart upcoming sleep**: if the match is scheduled in the future, the workflow sleeps until the start time rather than busy-polling.
- **Stale detection**: a `live` match still showing as such >24 h after its scheduled start exits with `status: 'stale'`.
- **Soft fetch**: in-loop fetch failures are swallowed and counted; after 5 consecutive nulls the workflow exits with `status: 'max_poll_overrun'`.

### VLR.gg quirk

The `data-utc-ts` attribute on match pages is **mislabeled** — it actually contains US Eastern time, not UTC. The parser handles this; logs and `step.sleepUntil` use true UTC.

## Internal Dependencies

- `@nurodev/worker-utils` — `ScheduleController` (cron router)
- `@valor/parser` — HTML parser for VLR.gg pages
- `@valor/vlr-client` — typed HTTP client for VLR.gg endpoints

## Cloudflare Bindings

Defined in `wrangler.jsonc`:

- `DISCORD_WEBHOOK_URL` — required secret
- `MATCH_TRACKER` — Workflow binding for `MatchTrackerWorkflow`

## Testing

- **Runner**: Vitest via `@cloudflare/vitest-pool-workers` (Miniflare)
- **HTTP mocking**: MSW. `__tests__/setup.ts` calls `server.listen({ onUnhandledRequest: 'bypass' })` and resets handlers between tests.
- **Workflow tests**: use `introspectWorkflowInstance` from `cloudflare:test` and `env.MATCH_TRACKER.create({ id, params })`. Use `instance.modify(m => m.disableRetryDelays())` when asserting on errored states.

## License

[MIT](../../LICENSE)
