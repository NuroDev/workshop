# @nurodev/discord-rich-presence

Cloudflare Durable Objects that hold a Discord Gateway connection and serve real-time Discord rich presence over WebSockets.

## Setup

```bash
pnpm add @nurodev/discord-rich-presence
```

To work on the package inside this repository, run `pnpm install` at the repository root.

## Exports

| Export                                  | Contents                                                                     |
| --------------------------------------- | ---------------------------------------------------------------------------- |
| `@nurodev/discord-rich-presence`        | `createRichPresence`, for a Durable Object that serves Discord rich presence |
| `@nurodev/discord-rich-presence/client` | `createClient`, a small WebSocket client for the Durable Object              |

`@nurodev/discord-rich-presence/client` imports nothing from `cloudflare:workers` and no schema library, so browser code can import it.

## Usage

`DiscordRichPresence` holds a Discord Gateway connection, tracks presence updates (status, Spotify, VS Code, custom status), stores the latest snapshot per user, and broadcasts each update to subscribed WebSocket clients.

Create the Durable Object class with the bot token, and export it from your Worker:

```ts
import { createRichPresence } from '@nurodev/discord-rich-presence';
import { env } from 'cloudflare:workers';

export const RichPresence = createRichPresence({
	token: env.DISCORD_BOT_TOKEN,
});
```

The bot needs the `GUILDS`, `GUILD_MEMBERS`, and `GUILD_PRESENCES` intents, and must share a guild with each user it reports on.

### One instance per bot

A Gateway session belongs to a bot token, and one connection receives the presence of every member of the bot's guilds. Use a single Durable Object instance per bot token, for example `env.PRESENCE.getByName('default')`. Do not name instances after Discord users: each instance would open its own Gateway session with the same token.

Extend the created class and override the `gatewayEnabled` getter to return `false` in an environment that must not hold a Gateway session, such as a preview deployment that shares the production token.

### Reading presence

`getPresence(userId)` returns the latest stored `RichPresenceData` for a user, or `null`.

```ts
const presence = await env.PRESENCE.getByName('default').getPresence(userId);
```

### Serving clients

Forward a WebSocket upgrade request to the instance with the path `/socket`. Any other request returns the health of the Gateway connection as JSON.

```ts
export default {
	fetch(request, env) {
		const url = new URL(request.url);
		url.pathname = '/socket';

		return env.PRESENCE.getByName('default').fetch(new Request(url, request));
	},
} satisfies ExportedHandler<Env>;
```

### Client

`createClient` connects to that route, subscribes to one user, keeps the connection alive, and calls `onPresence` with the stored presence and then with each update.

```ts
import { createClient } from '@nurodev/discord-rich-presence/client';

const client = createClient({
	onPresence: (presence) => {
		render(presence);
	},
	onStatusChange: (status) => {
		console.info(status);
	},
	url: 'wss://example.com/presence',
	userId: '123456789012345678',
});

// Later
client.close();
```

`url` is the WebSocket URL of a route in your Worker that forwards the upgrade request to the `/socket` path of the Durable Object. The client runs anywhere a global `WebSocket` exists.

The client does not reconnect. Create a new client when `onStatusChange` reports `disconnected`.
