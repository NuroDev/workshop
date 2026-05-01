## What it does

`@discord/listener` bridges the Discord Gateway WebSocket API with Cloudflare Durable Objects. It listens to Discord presence updates (online status, Spotify, VS Code activity, custom status) for specific users, transforms them into a normalized "Dora" format, persists them in Durable Object storage, and broadcasts changes to subscribed client WebSocket connections.

## Exports

Three subpath entry points (built by `tsdown` to `dist/*.mjs` with `.d.ts`):

| Export                         | Surface                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| `@discord/listener`            | `DoraListener` class + `DoraPresenceData` type — main consumer API                          |
| `@discord/listener/listener`   | `DiscordGatewayListener` base class — for building other Discord Gateway-driven listeners   |
| `@discord/listener/websockets` | `ListenerOpCodes`, `ListenerDispatchType`, `ListenerPayload` type — client-side WS protocol |

## Intended consumers

- Cloudflare Workers that expose a Durable Object presence service (e.g. a personal site backend that streams the author's live Discord status to the browser).
- Other Workers that want to build a different Discord Gateway listener on top of the base class.

## Usage

Extend `DoraListener` in your Worker's Durable Object and assign a Discord bot token:

```ts
import { DoraListener } from '@discord/listener';

export class MyPresenceListener extends DoraListener<Env> {
	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.token = env.DISCORD_BOT_TOKEN;
	}
}
```

Clients connect to `/socket` on the DO's `fetch` handler. Protocol opcodes (from `@discord/listener/websockets`):

- `Hello` (1) — server sends heartbeat interval on connect
- `Initialize` (2) — client sends a Discord user ID to subscribe to
- `Heartbeat` (3) — bidirectional keepalive
- `Dispatch` (0) — server sends presence data (init state or live updates)

`DoraListener#getPresence(id)` returns the latest stored `DoraPresenceData | null` for a user.

## Build output

`tsdown` emits ESM only, with `.d.ts` files, into `dist/`. `cloudflare:workers` is marked `neverBundle`. Entry points: `index`, `listener`, `websockets`.
