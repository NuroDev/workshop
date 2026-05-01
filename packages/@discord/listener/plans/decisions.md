## 2026-05-01 — Adopted plans/ structure

**Context**: Per the workshop-wide convention adopted on 2026-05-01.
**Decision**: This package uses the standard package plans set (api / roadmap / decisions).
**Consequences**: CLAUDE.md is now an index; detail lives here.

## Two-layer class hierarchy

**Context**: The Discord Gateway connection lifecycle (identify, resume, heartbeat via DO alarms, session persistence, reconnection) is independent from the business logic of normalizing presence data.
**Decision**: Split into `DiscordGatewayListener` (base, in `src/listener.ts`) and `DoraListener` (subclass, in `src/index.ts`) connected via `onStartup()` and `onDispatch()` hooks.
**Consequences**: Other listeners can reuse the gateway plumbing by extending `DiscordGatewayListener` directly (exported via the `./listener` subpath).

## Zod-first schema layer

**Context**: Discord Gateway payloads and the client WebSocket protocol both need runtime validation.
**Decision**: All data structures live as Zod schemas under `src/schemas/` (`discord.ts`, `dora.ts`, `utils.ts`, `websocket.ts`). Pure transformer functions (`src/utils/transformers.ts`) convert raw Discord dispatch payloads into Dora schema shapes.
**Consequences**: Types are derived from schemas, not hand-written. Transformers stay testable in isolation.

## ESM-only build with three subpath exports

**Context**: Consumers need different surfaces — the full `DoraListener`, the base class for custom listeners, and the client-side WS protocol constants (which a browser bundle should be able to import without dragging in DO code).
**Decision**: `tsdown` builds three entries (`index`, `listener`, `websockets`) as ESM with `.d.ts`, and `cloudflare:workers` is marked `neverBundle`.
**Consequences**: Browsers can import `@discord/listener/websockets` for opcodes/types without pulling DO-only modules.
