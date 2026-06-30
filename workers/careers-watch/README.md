# careers-watch

A Cloudflare Worker that watches Cloudflare's open roles and posts an interactive Discord notification when a **new** **Trust & Safety** role based in **London** appears. Each notification has an **Open listing** link button and an **Ignore** button that excludes the role from future notifications.

Roles come from Cloudflare's public Greenhouse board API; discovery runs daily (`0 9 * * *`) as a cron-scheduled Workflow.

## Setup

### 1. Create the Discord application

1. In the [Discord Developer Portal](https://discord.com/developers/applications), create a **New Application**.
2. On **General Information**, copy the **Public Key** → `DISCORD_PUBLIC_KEY`.
3. On **Bot**, add a bot and copy its **Token** → `DISCORD_BOT_TOKEN`.
4. Invite the bot to your server with the **Send Messages** permission (OAuth2 URL Generator → scopes `bot`).
5. Enable Developer Mode in Discord, right-click the target channel → **Copy Channel ID** → `DISCORD_CHANNEL_ID`.

### 2. Configure the worker

Put the two non-secret values in `wrangler.jsonc` `vars` (`DISCORD_PUBLIC_KEY`, `DISCORD_CHANNEL_ID`) and set the bot token as a secret:

```sh
pnpm wrangler secret put DISCORD_BOT_TOKEN --cwd workers/careers-watch
```

For local dev, copy `.dev.vars.example` to `.dev.vars` and fill in the values.

### 3. Create the KV namespace

```sh
pnpm wrangler kv namespace create JOB_STATE --cwd workers/careers-watch
```

Paste the returned `id` into the `kv_namespaces` entry in `wrangler.jsonc`.

### 4. Deploy, then register the interactions endpoint

```sh
pnpm deploy:careers-watch
```

Back in the Developer Portal → **General Information** → **Interactions Endpoint URL**, set:

```
https://careers-watch.<your-subdomain>.workers.dev/interactions
```

Discord sends a validation PING on save; the worker answers it. Once saved, the **Ignore** button works.

## Development

```sh
pnpm --filter @workers/careers-watch test       # vitest
pnpm --filter @workers/careers-watch typecheck   # tsgo
pnpm dev                                          # wrangler dev (from this dir)
```

Trigger a discovery run locally (with `wrangler dev` running):

```sh
wrangler workflows trigger careers-watch-job-watch
```

See [`plans/`](./plans) for architecture, testing, and decisions.
