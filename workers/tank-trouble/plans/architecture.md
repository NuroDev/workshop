# Architecture

## Surfaces

One Cloudflare Worker, served at `tank-trouble.nuro.dev` (custom domain), two surfaces:

1. **Static client** (`index.html` + `src/client/**`) — served ahead of the worker by the
   platform via the Vite plugin's asset build. `/` never reaches Hono in production.
2. **Hono API + WS forward** (`src/router.ts`) — `/api/rooms` (create), `/api/rooms/:code` (info),
   `/api/rooms/:code/ws` (join, upgrades to WebSocket and forwards to the room's Durable Object).

`src/index.ts` exports the default `fetch` handler and re-exports `TankRoom` (required for the
`durable_objects.bindings` in `wrangler.jsonc`).

## Protocol (`src/shared/protocol.ts`)

All wire shapes are Zod schemas, PascalCase, with TypeScript types derived via `z.infer`. The
worker imports schemas for runtime validation; the client imports only the derived types
(`import type`) so `zod` never ships to the browser bundle.

- `ClientMessageSchema` — `input` (full `PlayerInput` boolean set) | `ping`.
- `ServerMessageSchema` — `welcome` | `player-joined` | `player-left` | `round-start` | `state` |
  `round-end` | `pong` | `error`.
- `RoomStateSchema` — the full room snapshot sent in `welcome` (roster, phase, maze, tanks,
  bullets, round number).
- `MazeSchema` — `hWalls`/`vWalls` grids (see below) plus the seed that produced them.

Game-internal types (`RoundState`, `TankEntity`, `BulletEntity`, `GameEvent`) live in
`src/game/state.ts` as `interface`s — they never cross the wire, so they're not Zod schemas.

## Maze representation

A maze is `cols` x `rows` cells of `CELL_SIZE` world units. Walls are stored as two grids:

- `hWalls[r][c]` (`rows+1` x `cols`) — the wall segment above cell `(c, r)`. `hWalls[0]` is the
  top boundary, `hWalls[rows]` the bottom boundary.
- `vWalls[r][c]` (`rows` x `cols+1`) — the wall segment left of cell `(c, r)`. `vWalls[*][0]` is
  the left boundary, `vWalls[*][cols]` the right boundary.

`generateMaze(seed, cols, rows)` runs an iterative recursive backtracker (perfect maze, every cell
reachable), then removes `EXTRA_WALL_REMOVAL_RATIO` of the remaining interior walls (seeded
shuffle) to braid in loops. Outer boundary walls are never touched, so they're always present.
`mazeWallRects(maze)` expands the wall grids into `WallRect` collision/render rectangles, each
segment thickened by `WALL_THICKNESS` on every side so adjoining segments meet at corners.
`pickSpawns(maze, count, rng)` samples distinct cell centers, best-effort spacing them >= 2 cells
apart (Manhattan distance, up to 50 samples per spawn before falling back).

## Pure game core (`src/game/`)

`stepGame(state, inputs, walls)` advances a `RoundState` by exactly one `TICK_MS` (50 ms) tick,
mutating `state` and returning the events raised that tick. No wall-clock reads, no randomness —
fully deterministic given the same inputs and prior state. Phase handling:

- **`countdown`**: `phaseTicks` decrements each tick; tanks are frozen (no input applied). At 0,
  phase flips to `playing` in-place and a `countdown-finished` event is emitted.
- **`playing`**: tanks rotate/translate per input (heading normalized to `[-PI, PI]`) and slide
  off walls along the collision normal (`resolveCircleRect`); alive tanks are solid — overlapping
  pairs are pushed apart symmetrically each tick, then re-resolved against walls. A rising edge on
  `input.fire` (tracked via `tank.wasFiring`) spawns a shell at the barrel tip if the tank has
  fewer than `MAX_LIVE_BULLETS` live; when the muzzle is buried in a wall (point-blank shot), the
  spawn falls back inside the tank's own silhouette so the shell ricochets back instead of
  escaping the maze. Bullets integrate in `BULLET_SUBSTEPS` substeps per tick (anti-tunneling),
  reflect off walls (flip the velocity component along the hit normal), and are consumed on
  touching any alive tank (including the shooter). If at most one tank of an original 2+ roster is
  alive, `round-ended` is emitted (`winnerId` is the survivor, or `null` on a same-tick double
  kill) and phase flips to `round-end`; a stalemate force-draws (`winnerId: null`) once the round
  exceeds `ROUND_MAX_MS`, so a round can never run unbounded.
- **`round-end`**: `phaseTicks` decrements; bullets and tanks are frozen. At 0, an
  `intermission-finished` event is emitted — the Durable Object (not `stepGame`) decides whether
  to start a new round (a fresh maze needs an impure seed) or fall back to `lobby`.

`createRoundState(maze, tankIds, spawns)` builds the initial `countdown`-phase state for a round.

## Durable Object (`src/durable-objects/tank-room.ts`)

One `TankRoom` instance per room, addressed by `env.TANK_ROOM.getByName(code)`.

**RPC** (called on the stub from the router):

- `create(code)` — persists `{ code, createdAt, nextPlayerId, players: [], roundNumber: 0 }`,
  arms the janitor alarm, returns `false` if the room already existed (router regenerates the code
  and retries, up to 3 times).
- `getInfo()` — `{ phase, playerCount, round }`, or `null` if the room was never created (router
  maps to 404).

**`fetch(request)`** is WebSocket join only: `426` if not an `Upgrade: websocket` request, `404`
if uncreated, `409` if the roster is already at `MAX_PLAYERS`, `400` if `?name=` fails
`PlayerNameSchema` (defense in depth — the router already validated). On success: assign a
`p<n>` player id and the next `PLAYER_COLORS` entry, accept the socket via the hibernation API
(`ctx.acceptWebSocket` + `serializeAttachment({ playerId })`), add to the roster, persist, send
`welcome` (full `RoomState`) to the joiner, broadcast `player-joined` to everyone else, then start
the round lifecycle if the room now has >= 2 players and no round is active.

**Lifecycle**: in-memory `round: RoundState | null`, `walls: Array<WallRect>`,
`inputs: Map<playerId, PlayerInput>`, `interval`, `roundSawInput`. `startRound()` bumps the
persisted `roundNumber`, seeds from `crypto.getRandomValues`, generates a maze, picks spawns for
every currently-rostered player (mid-round joiners are spectators until the next `round-start`),
broadcasts `round-start`, and starts the `TICK_MS` interval if it isn't already running.
`advance()` runs `stepGame`, reacts to `round-ended` (bump the winner's score, persist, broadcast
`round-end`) and `intermission-finished` (restart only if >= 2 players **and** the ended round saw
at least one player input; an all-AFK room instead parks in `lobby` with the interval cleared so
the DO can hibernate — the next input or join wakes it), then broadcasts a `state` snapshot while
`playing`. `webSocketMessage` validates with `ClientMessageSchema.safeParse`, silently dropping
anything that doesn't parse (malformed JSON included); an `input` message marks the round active
and, when no round is live and >= 2 players are rostered, starts one (the idle-lobby wake path).
`webSocketClose`/`webSocketError` remove the player from the roster, mark their tank dead (not
deleted — this keeps the round's original tank count intact so the round-end check on the next
tick still fires correctly), broadcast `player-left`, and persist; when the last socket closes,
the interval is cleared and `ctx.storage.deleteAll()` drops the room (scores are room-scoped by
design). `alarm()` is the idle-room janitor: it mirrors that teardown (interval cleared, round
dropped, storage deleted) if no sockets are connected, otherwise re-arms `+ROOM_IDLE_TTL_MS`. The
constructor loads the persisted meta (including `roundNumber`) in `blockConcurrencyWhile` and
resumes in `lobby` without auto-starting a round; after an eviction or redeploy, the next player
input or join starts a fresh round — scores and the round counter survive via storage, only the
live round is lost.

## Client (`src/client/`)

No runtime dependencies. `main.ts` wires the home screen (name persisted to `localStorage`,
create/join) and the game screen (canvas, scoreboard, room code badge, status banner) together via
`net.ts` (WebSocket + heartbeat), `input.ts` (keyboard -> `PlayerInput`, only sends on change), and
`render.ts` (canvas draw loop). Rendering interpolates between the two most recent `state`
snapshots, rendering `INTERPOLATION_DELAY_MS` (75 ms) behind "now" so there is always a pair to
blend — tank positions and bullet positions lerp linearly, headings lerp along the shortest arc.
The maze and scoreboard update from `welcome`/`round-start`/`round-end`/roster messages, never
from `state` snapshots.
