# @nurodev/durable-discord-presence

A Cloudflare Durable Object that holds a Discord Gateway session and serves the live presence of chosen Discord users. It comes with a Worker that serves the object, and a small browser client that subscribes to it.

## Setup

```bash
pnpm add @nurodev/durable-discord-presence
```

To work on the package inside this repository, run `pnpm install` at the repository root.

You need a Discord bot with the **Server Members Intent** and the **Presence Intent** turned on. The bot must be in a server that each tracked user is a member of.

## Worker

The package is a complete Worker, so a `cloudflare.config.ts` is the only file you write. In a project that `cf init` created, replace the config with this one. Delete `src` and `test`, which this Worker does not need.

```ts
// cloudflare.config.ts
import * as entrypoint from '@nurodev/durable-discord-presence' with { type: 'cf-worker' };
import { env, exports } from '@nurodev/durable-discord-presence/config';
import { defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		compatibilityDate: '2026-10-01',
		entrypoint,
		env,
		exports,
		name: 'presence',
	},
});
```

`env` binds two secrets. Put both in `.env`, and keep that file out of Git.

```bash
DISCORD_BOT_TOKEN="your-bot-token"
DISCORD_USER_IDS="123456789012345678, 234567890123456789"
```

`DISCORD_USER_IDS` is a comma-separated list, and the object serves no other users. Deploy with the file, because a Worker that does not exist yet cannot hold secrets.

```bash
pnpm exec cf deploy --secrets-file .env
```

A `GET` to `/health`, under any route prefix, returns the health of the gateway as JSON.

To set a variable in the config instead, import `bindings` from `cf/config` and override it. This example also turns the gateway off in a preview.

```ts
export default defineConfig((ctx) => ({
	worker: {
		// The other options stay the same.
		env: {
			...env,
			DISCORD_GATEWAY_ENABLED: bindings.text(ctx.isPreview ? 'false' : 'true'),
			DISCORD_USER_IDS: bindings.text('123456789012345678'),
		},
	},
}));
```

## Client

```ts
import { subscribeToPresence } from '@nurodev/durable-discord-presence/client';

const { unsubscribe } = subscribeToPresence({
	onPresence: (presence) => render(presence),
	onStatus: (status) => setStatus(status),
	url: 'https://presence.example.com',
	userId: '123456789012345678',
});
```

`onPresence` receives the stored presence first, or `null` when there is none yet, then every update. `url` is where the Worker is served: an absolute URL, or a path on the same origin. `onStatus` is optional. The client reconnects by itself until you call `unsubscribe`.

```ts
import { getPresence } from '@nurodev/durable-discord-presence/client';

const result = await getPresence({ url: '/presence', userId: '123456789012345678' });
if (result.isOk()) render(result.value);
```

`getPresence` reads the presence once, or `null` when there is none yet, then closes the connection. Its `Result`, from `better-result`, is an error as soon as the connection fails, or when no answer comes within 5 seconds.

## Your own Worker

To add the object to a Worker that has code of its own, export the class from your entrypoint, and spread `env` and `exports` from `@nurodev/durable-discord-presence/config` into your config. Keep the export name `DurableDiscordPresence`. The object needs no binding.

The object serves the user named by the last path segment of the URL, so any route can forward to it. A WebSocket upgrade subscribes, and a plain `GET` returns the presence as JSON. Validate that JSON with `PresenceSchema`, a Zod schema from `@nurodev/durable-discord-presence/schemas`.

```ts
export { DurableDiscordPresence } from '@nurodev/durable-discord-presence';

// In the handler of a route such as `/presence/:userId`:
const stub = ctx.exports.DurableDiscordPresence.getByName('default');
return stub.fetch(request);

// Or read a presence over RPC:
const presence = await stub.getPresence('123456789012345678');
```

## Customise

Subclass the object to configure it in code, or to react to updates. Override `configure`, not class fields, because the constructor calls it first.

```ts
import { DurableDiscordPresence as BasePresence } from '@nurodev/durable-discord-presence';
import type {
	DurableDiscordPresenceOptions,
	Presence,
} from '@nurodev/durable-discord-presence';

export class DurableDiscordPresence extends BasePresence<Env> {
	protected override configure(): DurableDiscordPresenceOptions {
		return {
			gatewayEnabled: this.env.ENVIRONMENT === 'production',
			token: this.env.BOT_TOKEN,
			userIds: [this.env.DISCORD_USER_ID],
		};
	}

	protected override async onPresenceUpdate(presence: Presence): Promise<void> {
		await this.env.PRESENCE_QUEUE.send(presence);
	}
}
```

## Gateway

`DurableDiscordPresence` is built on the `Gateway` class. To hold the gateway session in a Durable Object of your own, use the class directly.

```ts
import { Gateway } from '@nurodev/durable-discord-presence/gateway';
import type { GatewayDispatch } from '@nurodev/durable-discord-presence/gateway';

export class Presence extends DurableObject<Env> {
	readonly #gateway = new Gateway({
		context: this.ctx,
		onDispatch: (payload) => this.onDispatch(payload),
		token: () => this.env.DISCORD_BOT_TOKEN,
	});

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		void this.#gateway.start();
	}

	async alarm(info?: AlarmInvocationInfo): Promise<void> {
		await this.#gateway.alarm(info);
	}

	onDispatch(payload: GatewayDispatch): void {
		// `GUILD_CREATE`, `GUILD_MEMBER_UPDATE`, or `PRESENCE_UPDATE`
	}
}
```

The object must be SQLite-backed, and its `alarm` must call `gateway.alarm`. The gateway owns the object's alarm, so do not call `ctx.storage.setAlarm` yourself. `gateway.health` reports the connection.

## Operations

- One bot token holds one gateway session. A deployment that shares a token with another, such as a preview, must turn the gateway off. Set the `DISCORD_GATEWAY_ENABLED` variable to `false`, or return `gatewayEnabled: false` from `configure`. It then serves stored presences without connecting.
- Each time the gateway connects afresh, rather than resuming, the object reads each tracked user's presence and profile from the server. A large server omits its offline members, so there a tracked user who went offline while the gateway was down keeps their last stored presence until their next update.
- The package writes no logs. `getHealth()`, over RPC, reports the connection status, the code of the last close from Discord, and when the next retry is due. The provided Worker serves the same at `/health`, without the session ID.
- After close code `4004` (wrong token) or `4014` (missing intent), the gateway waits one hour before it tries again. Once the cause is fixed, `reconnect()`, over RPC, tries again at once.
