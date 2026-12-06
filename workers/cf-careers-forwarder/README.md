# cf-careers-forwarder

A Cloudflare Worker with a scheduled job:

- A daily Cloudflare careers forwarder for new Trust & Safety roles based in London. Career notifications include **Open listing** and **Ignore** buttons.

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
pnpm cf workers secrets update DISCORD_BOT_TOKEN --cwd workers/cf-careers-forwarder
```

For local development, copy `.env.example` to `.env` and fill in the token.

### 2. Configure storage

`CAREERS_STATE` keeps the existing KV namespace id so career seen/ignored state survives the rename.

### 3. Deploy and register interactions

```sh
pnpm deploy:cf-careers-forwarder
```

Set the Discord application's **Interactions Endpoint URL** to:

```text
https://cf-careers-forwarder.<your-subdomain>.workers.dev/interactions
```

Discord sends a validation PING when the endpoint is saved.

## Deployment cutover

This configuration targets the `cf-careers-forwarder` Worker and Workflow. Deploying it does not rename or retire the previous `secretary` Worker or `secretary-careers-watch` Workflow.

1. Configure the new Worker's `DISCORD_BOT_TOKEN` secret and deploy it.
2. Update the Discord interactions endpoint to the URL above and verify its validation PING succeeds.
3. Update Cloudflare Workers Builds commands to `build:cf-careers-forwarder`, `deploy:cf-careers-forwarder`, and `preview:cf-careers-forwarder`, and build watch paths to those in [AGENTS.md](./AGENTS.md).
4. Disable the previous Workflow's daily schedule during cutover so only one Workflow sends notifications. After verifying the new Workflow, retire the previous Worker and Workflow.

The new Workflow keeps the 09:00 UTC daily schedule and reuses the existing production and preview KV namespaces. Seen and ignored job IDs remain available, while Workflow instance history stays with the previous Workflow.

## Development

```sh
pnpm --filter @workers/cf-careers-forwarder dev
pnpm build:cf-careers-forwarder
pnpm --filter @workers/cf-careers-forwarder preview
pnpm --filter @workers/cf-careers-forwarder test
pnpm --filter @workers/cf-careers-forwarder typecheck
```

Development and builds use Vite with the Cloudflare plugin. Deployment continues through `cf deploy`, which builds with Vite.

Trigger the Workflow with `pnpm dev` running:

```sh
cf workflows trigger cf-careers-forwarder
```

See the repository [architecture](../../ARCHITECTURE.md), [toolchain](../../TOOLCHAIN.md), and [style guide](../../STYLE_GUIDE.md).
