# @discord/listener

A Cloudflare Durable Object library for listening to Discord Gateway events and broadcasting real-time presence data over WebSockets.

## Setup

```bash
pnpm install
```

## Usage

Extend the `DoraListener` class in your Cloudflare Worker's Durable Object:

```ts
import { DoraListener } from '@discord/listener';

export class MyPresenceListener extends DoraListener<Env> {
	override token = this.env.DISCORD_BOT_TOKEN;
}
```

The listener connects to the Discord Gateway, tracks presence updates (status, Spotify, VS Code activity, custom status), and broadcasts them to subscribed WebSocket clients.

### Exports

| Export                         | Description                                                  |
| ------------------------------ | ------------------------------------------------------------ |
| `@discord/listener`            | `DoraListener`, the main Durable Object class                |
| `@discord/listener/listener`   | `DiscordGatewayListener`, the base gateway listener          |
| `@discord/listener/websockets` | WebSocket opcodes and payload types for client communication |

### WebSocket protocol

Connect to `/socket` with a WebSocket upgrade request. The server sends a `Hello` payload with a heartbeat interval. Clients should:

1. Send an `Initialize` payload with the Discord user ID to subscribe to
2. Receive an initial presence state via `Dispatch`
3. Send periodic `Heartbeat` payloads to keep the connection alive
4. Receive real-time `Dispatch` payloads on presence changes

## Scripts

| Command              | Description             |
| -------------------- | ----------------------- |
| `pnpm build`         | Build with Vite+ Pack   |
| `pnpm dev`           | Watch mode              |
| `pnpm test`          | Run tests               |
| `pnpm test:coverage` | Run tests with coverage |
| `pnpm typecheck`     | Type check              |
