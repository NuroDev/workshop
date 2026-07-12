# CLAUDE.md

**tank-trouble** is a real-time multiplayer Tank Trouble clone: top-down tanks in a randomly
generated maze, slow ricocheting shells, last tank alive wins the round. One `TankRoom` Durable
Object per room terminates hibernatable WebSockets and runs an authoritative 20 Hz tick; the same
worker serves a dependency-light canvas client as static assets.

## Critical rules

- **`src/game/` is pure** — no `Date.now()`, `Math.random()`, or Cloudflare imports. All
  randomness flows through `createRng(seed)`. This is what makes maze generation and physics
  unit-testable without a Durable Object.
- **Wire shapes live in `src/shared/protocol.ts`** as Zod schemas (source of truth); the worker
  imports the schemas, the client imports only the derived types (`import type`) so `zod` never
  ships to the browser.
- **Three `tsconfig.json`s** — root (`src`, no DOM), `src/client/tsconfig.json` (DOM libs, no
  workers globals), `__tests__/tsconfig.json`. They can't share a program: wrangler's generated
  types and `lib.dom` define conflicting `Response`/`WebSocket` globals.
- **One Durable Object instance per room** (`TankRoom`, addressed by `env.TANK_ROOM.getByName(code)`).
  All room state — roster, scores, phase, round simulation — lives there.
- **`setInterval` drives the 20 Hz tick**, started in `startRound()` and cleared once the room
  drops back to `lobby` or empties out. Alarms are too coarse for a real-time loop; they're used
  only for the idle-room janitor. Rounds force-draw after `ROUND_MAX_MS` and an all-AFK room parks
  in `lobby` (next input or join wakes it), so the loop can never pin the DO resident forever.
- **No `agents` package** — see `plans/decisions.md`.
- The `.swf` files at the repo root are inspiration only; never parse, move, or commit them.

## Commands

| Command           | Description                              |
| ----------------- | ---------------------------------------- |
| `pnpm cf-typegen` | Regenerate `worker-configuration.d.ts`   |
| `pnpm build`      | `vite build`                             |
| `pnpm deploy`     | `vite build && wrangler deploy`          |
| `pnpm dev`        | `vite dev` (runs the DO + WS in workerd) |
| `pnpm test`       | Run vitest once (Workers pool)           |
| `pnpm typecheck`  | `tsgo` across the three programs         |

## Plans

- [Architecture](./plans/architecture.md) — protocol, DO lifecycle, tick model, client rendering.
- [Roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions.
- [Testing](./plans/testing.md) — Workers pool setup, pure-core strategy, client coverage exclusion.
- [Decisions](./plans/decisions.md) — dated ADR log.

For workshop-wide conventions, see [../../plans/style-guide.md](../../plans/style-guide.md) and
[../../plans/toolchain.md](../../plans/toolchain.md).
