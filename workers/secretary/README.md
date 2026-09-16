# secretary

A Cloudflare Worker with two scheduled jobs:

- A daily Cloudflare careers watch for new Trust & Safety roles based in London. Career notifications include **Open listing** and **Ignore** buttons.
- A Thursday digest of verified public activities near **Stotfold, Bedfordshire** during the next 14 days.

Career data comes from Cloudflare's public Greenhouse board API. Local events come from Alibaba Qwen's native web search through the Cloudflare AI binding and AI Gateway.

## Setup

### 1. Configure Discord

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications).
2. Copy its **Public Key** into `DISCORD_PUBLIC_KEY` in `wrangler.jsonc`.
3. Create a bot and save its token as the `DISCORD_BOT_TOKEN` Worker secret.
4. Invite the bot with the **Send Messages** permission.
5. Copy the careers channel id into `DISCORD_CAREERS_CHANNEL_ID`.
6. Create a local-events channel and copy its id into `DISCORD_EVENTS_CHANNEL_ID`.

Set the bot token:

```sh
pnpm wrangler secret put DISCORD_BOT_TOKEN --cwd workers/secretary
```

For local development, copy `.env.example` to `.env` and fill in the token.

### 2. Configure storage and AI Gateway

`CAREERS_STATE` keeps the existing KV namespace id so career seen/ignored state survives the rename. `EVENT_STATE` has no id initially, so Wrangler automatically provisions it on the first deploy and writes the id into `wrangler.jsonc`.

The local-events workflow calls `alibaba/qwen3.5-397b-a17b` through the `AI` binding and the `default` AI Gateway. Enable Unified Billing and add credits before triggering it.

### 3. Deploy and register interactions

```sh
pnpm deploy:secretary
```

Set the Discord application's **Interactions Endpoint URL** to:

```text
https://secretary.<your-subdomain>.workers.dev/interactions
```

Discord sends a validation PING when the endpoint is saved.

## Development

```sh
pnpm --filter @workers/secretary test
pnpm --filter @workers/secretary typecheck
```

Trigger either Workflow with `wrangler dev` running:

```sh
wrangler workflows trigger secretary-careers-watch
wrangler workflows trigger secretary-local-events
```

The tests mock the AI binding, so they do not make chargeable web-search requests.

See the repository [architecture](../../ARCHITECTURE.md), [toolchain](../../TOOLCHAIN.md), and [style guide](../../STYLE_GUIDE.md).
