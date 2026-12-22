# Synology registry Worker

- Keep the catalog response in the shape Package Center expects: a `{ "packages": [...] }` object with the protocol's snake_case field names.
- Each package lives in `src/packages/<id>/` as a `RegistryPackage` (`src/lib/package.ts`) listed in `src/packages/index.ts`. Keep package-specific logic there, and shared Package Center, platform and SPK logic in `src/lib/`.
- Arch families in `src/lib/platform.ts` come from spksrc's `mk/spksrc.common/archs.mk`; the Tailscale architecture names in `src/packages/tailscale/index.ts` come from `release/dist/synology/targets.go`. Update both together.
- Tailscale's static package metadata mirrors the `INFO` fields in Tailscale's `release/dist/synology/pkgs.go`. Check it there rather than inventing values.
- Keep Tailscale's `link` pointing at `pkgs.tailscale.com`. The Worker serves only Rex's packages, because Rex publishes none.
- A Rex package must be byte-identical for a given release: no clock reads or request data in `src/packages/rex/` or `src/lib/spk/`. Bump `PACKAGE_REVISION` whenever the packaging changes.
- An upstream failure is a `502`, never an empty catalog. An empty catalog tells DSM the package no longer exists.
- Run `pnpm --filter @workers/syno-registry typecheck` and `test` after changes.

## Cloudflare build watch paths

- Include (repository-relative): `workers/syno-registry/*`, `packages/@result/fetch/*`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `vite.config.ts`, `tsconfig.json`.
- Exclude: none. Keep these dashboard settings in sync when workspace dependencies change.
