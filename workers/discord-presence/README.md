# @workers/discord-presence

A Worker that hosts [`@nurodev/durable-discord-presence`](../../packages/@nurodev/durable-discord-presence): the package's Worker and its Durable Object, with no code of its own. It holds the Discord Gateway session and serves the live presence of the users in `DISCORD_USER_IDS`, which `cloudflare.config.ts` sets.

It is a Worker of its own so that the deploys and previews of other Workers never touch the gateway session.

## Setup

```bash
pnpm install
cp .env.example .env
```

For local development use a test bot, not the production one. One bot token holds one gateway session, so a dev server with the production token cuts off the deployed Worker. The bot needs the **Server Members Intent** and the **Presence Intent**, and must share a server with each tracked user.

## Secrets

- `DISCORD_BOT_TOKEN`: the token of the bot the gateway identifies as. Put it in `.env` for local development.

## Local development

Start the dev server from this folder. It listens on http://localhost:5173.

```bash
pnpm dev
```

The first request wakes the Durable Object, which connects the gateway. Read the gateway's health, then a tracked user's presence.

```bash
curl http://localhost:5173/health
curl http://localhost:5173/84300695947218944
```

Discord accepted the token once `/health` reports `"connected": true`. A rejected token leaves `"status": "disconnected"` with `lastClose.code` of `4004`, and a missing intent `4014`.

After either code the gateway waits an hour before it tries again, until the `retryAt` of `/health`, and it stores the wait. To retry at once, stop the dev server and delete `.cloudflare/state`.

## Operations

- A preview deploy sets `DISCORD_GATEWAY_ENABLED` to `false`, so it never opens a gateway session and leaves the token to the deployed Worker.
- The tests run the built Worker with a placeholder token and the gateway off, so they never reach Discord.
