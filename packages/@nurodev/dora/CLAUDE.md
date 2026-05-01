# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

`@nurodev/dora` is a shared library that bridges the Discord Gateway WebSocket API with Cloudflare Durable Objects. It listens to Discord presence updates (online status, Spotify, VS Code activity, custom status) for specific users, transforms them into a normalized "Dora" format, stores them in Durable Object storage, and broadcasts changes to subscribed client WebSocket connections.

## Commands

| Command                 | Description              |
| ----------------------- | ------------------------ |
| `bun run build`         | Build with tsdown        |
| `bun run dev`           | Build in watch mode      |
| `bun run test`          | Run tests with Vitest    |
| `bun run test:coverage` | Run tests with coverage  |
| `bun run typecheck`     | TypeScript type checking |

Run a single test file: `bunx vitest run __tests__/foo.test.ts`

## Testing

Tests use Vitest and live in `__tests__/**/*.test.ts`, mirroring the `src/` layout (e.g. `src/schemas/discord.ts` → `__tests__/schemas/discord.test.ts`). External HTTP is mocked with MSW — handlers go in `__tests__/mocks/server.ts` and the global setup in `__tests__/setup.ts` enforces `onUnhandledRequest: 'error'`. Use the `~/` path alias for imports from `src/`.

## Architecture

### Two-layer class hierarchy

1. **`DiscordGatewayListener`** (`src/listener.ts`) — Base Durable Object that manages the raw Discord Gateway WebSocket connection. Handles identify/resume, heartbeating via DO alarms, session persistence, and reconnection. Exposes `onStartup()` and `onDispatch()` hooks for subclasses.

2. **`DoraListener`** (`src/index.ts`) — Extends `DiscordGatewayListener`. Implements the business logic: transforms `PRESENCE_UPDATE` and `GUILD_MEMBER_UPDATE` dispatch events into Dora schemas, persists them in DO storage, and broadcasts to subscribed client WebSockets.

### Three entry points (exports)

- `.` — `DoraListener` class + `DoraPresenceData` type (main consumer API)
- `./listener` — `DiscordGatewayListener` base class (for building other listeners)
- `./websockets` — `ListenerOpCodes`, `ListenerDispatchType`, and `ListenerPayload` type (client-side WebSocket protocol constants)

### Client WebSocket protocol

Clients connect to `/socket` on the Durable Object's fetch handler. The protocol uses custom opcodes (`ListenerOpCodes` in `src/schemas/websocket.ts`):

- **Hello (1)** — Server sends heartbeat interval on connect
- **Initialize (2)** — Client sends a user ID to subscribe to
- **Heartbeat (3)** — Bidirectional keepalive
- **Dispatch (0)** — Server sends presence data (init state or live updates)

### Schema layer (`src/schemas/`)

All data structures are defined as Zod schemas. Key files:

- `discord.ts` — Raw Discord Gateway payload parsing
- `dora.ts` — Normalized output types (`DoraPresenceData`, `DoraUser`, Spotify/VSCode/CustomStatus shapes)
- `utils.ts` — Shared enums (status codes, readable status labels)
- `websocket.ts` — Client WebSocket protocol schemas and opcodes

### Transformers (`src/utils/transformers.ts`)

Pure functions that convert raw Discord dispatch payloads into Dora schema shapes. Activity type `2` = Spotify, type `4` = custom status, application ID `383226320970055681` = VS Code.

### Path alias

`~/` maps to `./src/` (configured in both `tsconfig.json` and `vitest.config.ts`).
