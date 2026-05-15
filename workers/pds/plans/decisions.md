# Decisions

## 2026-05-01 — Adopted plans/ structure

**Context**: Per the workshop-wide convention adopted on 2026-05-01.
**Decision**: This worker uses the standard worker plans set (architecture /
roadmap / testing / decisions).
**Consequences**: CLAUDE.md is now an index; detail lives here.

## 2026-04-27 — Patched @getcirrus/pds@0.13.0

**Context**: Upstream `@getcirrus/pds@0.13.0` left empty rows in the
`collections` cache after the last record in a collection was deleted, and
`getRepoStatus` always reported `active: true` regardless of the account's
real activation state.
**Decision**: Apply `patches/@getcirrus%2Fpds@0.13.0.patch` via Bun's patch
mechanism. The patch (a) adds `SqliteRepoStorage.removeCollection` and calls
it from `AccountDurableObject` after a delete leaves the collection empty,
and (b) makes `getRepoStatus` consult `rpcGetActive()` and return
`status: "deactivated"` when inactive.
**Consequences**: Must re-apply / re-evaluate on every `@getcirrus/pds`
upgrade. Drop the patch once upstream ships an equivalent fix.

## 2026-05-05 — Forward-ported patch to @getcirrus/pds@0.14.0

**Context**: Upgraded `@getcirrus/pds` from 0.13.0 to 0.14.0. Upstream 0.14.0
adopted the `getRepoStatus` activation-state fix from the 0.13.0 patch — that
hunk is no longer needed.
**Decision**: Drop the `getRepoStatus` hunk and re-apply only the empty
collection cache pruning hunk against 0.14.0 as
`patches/@getcirrus%2Fpds@0.14.0.patch`.
**Consequences**: Patch is now smaller (one fix instead of two). Continue to
re-evaluate on every upgrade; drop the patch entirely once upstream prunes
empty collections from the cache after the last record is deleted.

## 2026-05-15 — Dropped @getcirrus/pds patch (upgraded to 0.15.1)

**Context**: Upstream `@getcirrus/pds@0.15.1` adopted the empty collection
cache pruning fix (`SqliteRepoStorage.removeCollection` plus the
post-delete `walkRecords` check in `AccountDurableObject`). The remaining
patch hunk is now redundant. 0.15.2 exists but is blocked by Bun's
minimum-release-age policy at the time of upgrade.
**Decision**: Bump `@getcirrus/pds` to `^0.15.1`, delete
`patches/@getcirrus%2Fpds@0.14.0.patch`, and remove the
`patchedDependencies` entry from the root `package.json`.
**Consequences**: No more patch to forward-port on future upgrades. Track
upstream for any future regressions in this area.
