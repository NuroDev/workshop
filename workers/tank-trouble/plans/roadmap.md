# Roadmap

## Now

- Ship the core loop: create/join a room, 2-4 players, randomly generated maze per round,
  authoritative 20 Hz simulation, scores accumulate across rounds, room + scores torn down when
  the last player leaves.

## Next

- Reconnect/resume of a dropped session (currently a reload rejoins as a brand-new player and
  loses the old tank/score entry until the room's roster naturally cleans it up on disconnect).
- Client-side prediction / lag compensation — v1 renders server snapshots only, interpolated
  75 ms behind "now"; no local prediction of the player's own tank.
- Spectator UI beyond a plain "wait for next round" status line.

## Later

- Touch/mobile controls, gamepad support.
- Sound effects.
- Public room browser / matchmaking (currently share-a-code only, by design — see
  `plans/decisions.md`).
- Rate limiting / per-identity join binding on the public API (consciously deferred for a
  share-a-code hobby deployment — see the 2026-07-12 PR #24 entry in `plans/decisions.md`;
  mandatory revisit if a public room browser ships).
- Idle-lobby client banner: a room parked by the AFK gate shows the last `round-end` banner until
  someone presses a key; a dedicated "press any key to start the next round" status needs a small
  protocol addition.

## Open questions

- **Seed prediction**: the maze seed is drawn from `crypto.getRandomValues` server-side and never
  exposed pre-round, so clients can't precompute the maze ahead of `round-start`. Worth confirming
  this is fine for perceived latency once real playtesting happens.
- **Reconnect semantics**: if reconnect ships, does a rejoin restore the player's mid-round tank
  (position, alive state) or only their score? Needs a product decision, not just an engineering
  one.
- **Touch controls**: no UI real estate reserved for on-screen buttons yet; would need a game
  screen layout pass.
