# secretary

A Cloudflare Worker with a scheduled job:

- A daily Cloudflare careers watch for new Trust & Safety roles based in London. Career notifications include **Open listing** and **Ignore** buttons.

Career data comes from Cloudflare's public Greenhouse board API.

## Setup

### 1. Configure Discord

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications).
2. Copy its **Public Key** into `DISCORD_PUBLIC_KEY` in `cloudflare.config.ts`.
3. Create a bot and save its token as the `DISCORD_BOT_TOKEN` Worker secret.
4. Invite the bot with the **Send Messages** permission.
5. Copy the careers channel id into `DISCORD_CAREERS_CHANNEL_ID`.

Set the bot token:

```sh
pnpm cf workers secrets update DISCORD_BOT_TOKEN --cwd workers/secretary
```

For local development, copy `.env.example` to `.env` and fill in the token.

### 2. Configure storage

`CAREERS_STATE` keeps the existing KV namespace id so career seen/ignored state survives the rename.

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
pnpm --filter @workers/secretary dev
pnpm build:secretary
pnpm --filter @workers/secretary preview
pnpm --filter @workers/secretary test
pnpm --filter @workers/secretary typecheck
```

Development and builds use Vite with the Cloudflare plugin. Deployment continues through `cf deploy`, which builds with Vite.

Trigger the Workflow with `pnpm dev` running:

```sh
cf workflows trigger secretary-careers-watch
```

See the repository [architecture](../../ARCHITECTURE.md), [toolchain](../../TOOLCHAIN.md), and [style guide](../../STYLE_GUIDE.md).
