# CLAUDE.md — @workers/pds

Single-user AT Protocol PDS on Cloudflare Workers. The worker itself is a
one-line re-export of `@getcirrus/pds`; all routing, storage, and identity
logic lives in that upstream package.

Deployed to `nuro.pds.nuro.dev` for the account `did:plc:qrn3aabiuek2nu2nb4nxtorp`
(`nuro.dev`).

## Critical rules

- **Do not change `DATA_LOCATION`** in `wrangler.jsonc` after the PDS is live —
  it pins Durable Object placement and breaks the account if changed.
- **Do not commit secrets**. `.dev.vars` is local-only. Production secrets are
  set via `wrangler secret put` (or `bun pds init --production`).
- **Patch awareness** — `@getcirrus/pds@0.13.0` is patched via
  `patches/@getcirrus%2Fpds@0.13.0.patch`. Re-evaluate on every upgrade. See
  [decisions](./plans/decisions.md).
- **Vite alias for `pino`** in `vite.config.ts` is required for dev — don't
  remove it.
- Operator workflows (`init`, `migrate`, `identity`, `activate`, …) run via
  `bun pds <cmd>`. See `README.md` and `guides/` for runbooks.

## Plans

- [Architecture](./plans/architecture.md) — what the worker does, bindings,
  vars, secrets, request flow.
- [Roadmap](./plans/roadmap.md) — current focus, upstream upgrade tracking.
- [Testing](./plans/testing.md) — current status (none) and conventions if
  tests are added.
- [Decisions](./plans/decisions.md) — adopted plans/ structure, the
  `@getcirrus/pds` patch.

## See also

- `README.md` — user-facing setup, migration, and CLI reference.
- `guides/migrating-back-to-bluesky.md`, `guides/renaming-the-pds.md` —
  operator runbooks.
