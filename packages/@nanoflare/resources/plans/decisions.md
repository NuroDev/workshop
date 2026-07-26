# Decisions

## 2026-07-26 — Config on a non-enumerable registry symbol

**Context**: `cf.worker()` must return something that is _both_ a valid
workerd `export default` and a description of the worker.

**Decision**: Return `{ fetch }` with the rest of the options attached under a
non-enumerable `Symbol.for('nanoflare.worker-definition')` property, frozen
and snapshotted.

**Consequences**: Non-enumerable matters because workerd inspects the default
export and rejects non-handler values — the same constraint that forced
`@nanoflare/worker-entry`'s binding constant into its own subpath. `Symbol.for`
matters because a declared worker is bundled, so the reader holds a different
copy of this module and only the global registry shares the key. Both are
covered by tests, including one that bundles and serves a declared worker in
real workerd.
