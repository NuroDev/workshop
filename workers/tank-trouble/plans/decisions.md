# Decisions

## 2026-07-12: Plain Durable Objects, not the `agents` package

The Agents SDK (`agents` package) layers state-sync, chat, and AI-tooling abstractions over
Durable Objects. A 20 Hz authoritative game loop needs none of that — it needs raw hibernatable
WebSockets, `setInterval`, alarms, and storage, all first-class on plain DOs (see the existing
`Universe` DO in `workers/site`). Using `agents` would add a dependency and an abstraction layer
with no payoff for this worker. `TankRoom` extends `DurableObject<Env>` directly, modeled on
`Universe`.

## 2026-07-12: String-discriminated wire protocol, not `Universe`'s numeric `op`/`d` envelope

`Universe` uses a numeric `UniverseOpCode` + `d` payload envelope. `tank-trouble` instead uses Zod
`discriminatedUnion('type', [...])` schemas with string literal `type` fields
(`ClientMessageSchema`, `ServerMessageSchema`). String discriminants are required for
`z.discriminatedUnion` to validate untrusted client input (the numeric envelope has no runtime
schema at all in `Universe` — it's trusted because the DO is the only sender) and are
self-documenting on the wire. Client-to-server messages are the attack surface here (game state
inputs), so schema validation at the boundary is load-bearing in a way it isn't for `Universe`'s
one-way broadcast.

## 2026-07-12: `setInterval` tick loop + storage only at phase boundaries

The 20 Hz simulation runs on a plain `setInterval(() => this.advance(), TICK_MS)` inside the DO,
started when a round begins and cleared when the room falls back to `lobby` or empties. This is
the intended pattern for a real-time game loop on Durable Objects — alarms fire at most once and
are far too coarse for 50 ms ticks. The interval keeps the DO resident for the duration of a live
round; if the runtime evicts it anyway, the constructor's `blockConcurrencyWhile` reload falls
back to `lobby` and restarts a fresh round once >= 2 players are present, so the degradation is
"scores kept, round restarts," never a crash. Storage writes (`loadRoomMeta`/`persistRoomMeta`)
happen only at join/leave/round-end boundaries, wrapped in `Result.tryPromise` — never on the
hot per-tick path.

## 2026-07-12: Vite plugin + vanilla canvas client, no UI framework

`@cloudflare/vite-plugin` (already in the catalog, blessed in `plans/toolchain.md` for "Workers
that ship a frontend") builds the worker and a static client together, wiring a
`.wrangler/deploy/config.json` redirect so root `wrangler deploy --cwd` picks up the built config
(same mechanism `workers/foundation` relies on). The client itself is vanilla TypeScript +
`<canvas>` with hand-written CSS — one screen of chrome (home + game) doesn't justify a UI
framework, Tailwind, or a client-side router, and keeping it dependency-free means the bundle
served on every room join stays tiny.
