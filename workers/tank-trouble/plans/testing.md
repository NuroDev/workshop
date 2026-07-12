# Testing

## Setup

- **Pool**: `@cloudflare/vitest-pool-workers` via `cloudflareTest({ wrangler: { configPath:
'./wrangler.jsonc' } })` — real Workers runtime (Miniflare), not Node.
- **Alias**: `~` -> `./src` (same as the worker's `tsconfig.json`).
- **Location**: `__tests__/*.test.ts`.
- **Bindings**: `import { env } from 'cloudflare:workers'` for `env.TANK_ROOM`; no msw, no setup
  file, no extra bindings (matches `careers-watch`'s shape, minus its KV/secret bindings this
  worker doesn't have).
- **Isolation**: unique room codes per test — each code addresses a distinct Durable Object
  instance with its own storage, so tests never bleed into each other. Close every socket a test
  opens.

## Strategy

Pure-core tests carry the coverage weight; Durable Object tests cover socket lifecycle and
transport only.

- `src/game/**` (maze, physics, rng) is pure — deterministic given a seed, no DO or wall-clock
  dependency — so it's exhaustively unit-tested directly: `generateMaze`/`mazeWallRects`/
  `pickSpawns` in `maze.test.ts`, `stepGame`/`resolveCircleRect` in `physics.test.ts` (hand-built
  tiny mazes, driven tick by tick).
- `src/shared/protocol.ts` schemas are tested directly in `protocol.test.ts` (accept/reject
  shapes), independent of the transport.
- `src/router.ts` is tested through `app.fetch(request, env)` in `rooms-api.test.ts` (the
  `careers-watch` style, no real network).
- `src/durable-objects/tank-room.ts` is tested end-to-end through
  `env.TANK_ROOM.getByName(...)`, upgrading via `stub.fetch()` with an `Upgrade: websocket` header
  and `response.webSocket.accept()` — join/leave broadcasts, the 400/404/409/426 fetch guards, and
  malformed-message resilience. The 3 s countdown means these tests need a longer-than-default
  timeout (~10 s). Score math itself is covered in `physics.test.ts`; the DO test only asserts that
  `round-end` broadcasts with the expected shape, since driving a full kill through the live 20 Hz
  loop is flakier than asserting on the pure step function.

## Coverage

Target: repo-wide 80% line goal, applied to `src/game/**`, `src/shared/**`, `src/lib/**`, and
`src/router.ts`. **`src/client/**`is excluded** — it's browser-only canvas/DOM code with no DOM
in the Workers pool, so there is nothing to unit test here without a browser test runner (not
worth adding for a one-screen client). Manual smoke testing (two browser tabs) covers it instead —
see the coder's`CHANGES.md` for the smoke-test steps.
