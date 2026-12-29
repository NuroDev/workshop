# @workers/synology-registry

A package source for Synology Package Center, so that DSM installs and updates third-party packages itself. The Worker hosts [`@nurodev/synology-registry`](../../packages/@nurodev/synology-registry/README.md), which explains how the registry works.

It offers two packages.

- [Tailscale](https://pkgs.tailscale.com/stable/) publishes `.spk` files but no package source. DSM downloads each one straight from Tailscale.
- [Rex](https://www.superlogical.com/rex) publishes no `.spk`. The registry builds one around each Linux release and serves it. The package puts `rex` and `rex-open` on the `PATH` of a DSM 7 NAS on `x86_64` or `armv8`. It does not start a Rex server. Its `.spk` wraps the upstream `.tar.gz` byte for byte as `package.tgz`, and fails the download when the archive misses the release's SHA-256.

## Setup

```bash
pnpm install
```

The Worker has no secrets and no bindings.

## Local development

Start the dev server from this folder. It listens on http://localhost:5173.

```bash
pnpm dev
```

Then ask for a catalog the way a DS920+ on DSM 7.2 does.

```bash
curl 'http://localhost:5173/?arch=apollolake&major=7&minor=2&build=72806'
```

The first request downloads each `.spk`, about 40 MB for Tailscale and 20 MB for Rex, to hash it. Later requests read the digest from the cache.

## Add it to DSM

1. In **Package Center**, open **Settings**, then **General**, and set **Trust Level** to **Any publisher**. Synology does not sign third-party packages.
2. Open **Settings**, then **Package Sources**, and select **Add**. Enter any name, and `https://synology-registry.<subdomain>.workers.dev` as the location.

The packages appear under the **Community** tab.

## Add a package

A package is a folder in `src/packages`. It knows only its upstream. The registry adds the thumbnail URL, the digest, and the caching. `src/packages/tailscale` links to its publisher's `.spk`, and `src/packages/rex` builds its own. The [package README](../../packages/@nurodev/synology-registry/README.md) shows both kinds of entry.

1. Create `src/packages/<id>/index.ts` with an `UpstreamPackage` or a `BuiltPackage`, and put its icon beside it.
2. Put its Zod schemas in `src/packages/<id>/schemas`.
3. Add it to `packages` in `src/index.ts`. The catalog keeps that order.

## Scope

- The stable channels of Tailscale and Rex only.
- Rex on DSM 7 only, which runs a package as its own user.
- DSM only, not the SRM of Synology routers.
