# Synology registry Worker

- Keep the catalog response in the shape Package Center expects: a `{ "packages": [...] }` object with the protocol's snake_case field names.
- Platform mappings in `src/lib/arch.ts` come from spksrc's `mk/spksrc.common/archs.mk`; the Tailscale architecture names come from `release/dist/synology/targets.go`. Update both together.
- Static package metadata mirrors the `INFO` fields in Tailscale's `release/dist/synology/pkgs.go`. Check it there rather than inventing values.
- Keep `link` pointing at `pkgs.tailscale.com`. This Worker serves metadata, not package downloads.
- An upstream failure is a `502`, never an empty catalog. An empty catalog tells DSM the package no longer exists.
- Run `pnpm --filter @workers/syno-registry typecheck` and `test` after changes.

## Cloudflare build watch paths

- Include (repository-relative): `workers/syno-registry/*`, `packages/@result/fetch/*`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `vite.config.ts`, `tsconfig.json`.
- Exclude: none. Keep these dashboard settings in sync when workspace dependencies change.
