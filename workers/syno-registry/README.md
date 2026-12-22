# Synology Registry Worker

Serves a Synology Package Center package source, so DSM installs and updates these packages itself instead of you downloading an `.spk` by hand:

- [Tailscale](https://tailscale.com), from [Tailscale's package registry](https://pkgs.tailscale.com/stable/). Synology's own Tailscale package is abandoned, and Tailscale's registry is a plain file listing that Package Center cannot read.
- [Rex](https://www.superlogical.com/rex), from Superlogical's stable release channel. Rex publishes no `.spk` at all, so this Worker builds one from each release.

## Setup

```bash
pnpm --filter @workers/syno-registry dev
```

Deploy it, then in DSM:

1. In **Package Center**, open **Settings**, then **Package Sources**, and choose **Add**. Use any name and the Worker's URL (`https://syno-registry.<subdomain>.workers.dev`).
2. In **Package Center**, open **Settings**, then **General**, and set **Trust Level** to **Any publisher**. Neither package carries a Synology signature, and DSM 7 offers third-party sources no way to supply a keyring. This setting applies to every package source, not only this one.

Both packages then appear under the **Community** tab, and DSM reports new releases like any other package.

## How it works

Package Center asks a source for a catalog with a `GET` (or form `POST`) carrying the device's platform and firmware:

```
?arch=apollolake&major=7&minor=2&build=72806&language=enu&package_update_channel=stable
```

The Worker answers with every package that has a build for that device:

1. `arch` is the NAS _platform_, while packages are built per arch family, so [`src/lib/platform.ts`](src/lib/platform.ts) maps between them (`apollolake` to `x86_64`, `rtd1296` to `armv8`). Tailscale also builds for some platforms by name. Rex's `x86_64` platforms get `linux-amd64` and its `armv8` platforms get `linux-arm64`.
2. `major` (or `build`, when `major` is absent) picks the `dsm6` or `dsm7` package out of Tailscale's index. Rex is DSM 7 only.
3. Package Center verifies each download against the catalog's `md5`, which neither upstream publishes, so the Worker streams each package once per release to hash it and caches the result.

A platform with no build (PowerPC, say) gets no entry for that package. An unreadable upstream gets a `502` for the whole catalog, so DSM reports an error rather than dropping a package it would then treat as removed.

### Tailscale

`link` points straight at `pkgs.tailscale.com`, so the download never passes through this Worker.

### Rex

The catalog follows `https://blob.superlogical.com/api/releases/rex/stable`, so a new stable release appears in Package Center with no change here. DSM versions allow only numbers, so release `1.0.1` becomes package version `1.0.1-10000011`: the build number encodes the release and the packaging revision (`PACKAGE_REVISION` in [`src/packages/rex/index.ts`](src/packages/rex/index.ts)). Bump the revision whenever the packaging changes, so DSM offers the repackaged release as an update.

`link` points at this Worker's `/rex/<commit>/rex-<arch>-<version>.spk`, which builds the package as it streams:

- Rex's `rex-linux-<arch>.tar.gz` holds one file, the `rex` binary, so it is the package's `package.tgz` byte for byte. The Worker never decompresses it.
- The Worker writes the rest of the archive around it: `INFO`, both icons, `conf/privilege`, `conf/resource`, and the scripts. Every timestamp is the release's own, so the same release always yields the same bytes and the cached `md5` stays true.
- When it hashes a release, the Worker also checks the archive against the SHA-256 in Superlogical's release, and serves no catalog until it matches.
- A link for a release that is no longer current answers `404`. Package Center fetches a fresh catalog the next time it checks.

The package installs `rex` into `/var/packages/rex/target` and links `rex` and `rex-open` into `/usr/local/bin` through DSM's `usr-local-linker` resource. DSM keeps those links only while the package is running, so it has a start and stop with nothing to run.

The package does not run the Rex server. DSM 7 runs third-party packages as their own unprivileged user, so a server the package started would open every terminal as that user, without your home directory or `sudo`. Run the server as yourself instead, for example from a DSM Task Scheduler boot-up task:

```sh
rex server start --tailscale --tailscale-hostname <name>
```

## Adding a package

Each package is one module in `src/packages/<id>/` that exports a `RegistryPackage` ([`src/lib/package.ts`](src/lib/package.ts)), listed once in [`src/packages/index.ts`](src/packages/index.ts). A package gives:

- `id`: its path segment on this Worker.
- `info`: the name, description, maintainer and distributor Package Center shows.
- `icon`: an SVG or PNG, served at `/<id>/icon.svg` or `/<id>/icon.png` as the catalog thumbnail.
- `resolve(device, base)`: the `link`, `version` and `md5` digest of the build that fits a device. Return `undefined` when nothing fits, or an `Err` when the upstream cannot be read.
- `download` (optional): for a package with no upstream `.spk`, the `.spk` this Worker builds at `/<id>/<release>/<filename>`.

The catalog's shared fields, the icon route and the download route all come from that description. Tailscale shows the shape for a package that publishes its own `.spk` files. Rex shows it for one that this Worker builds with [`src/lib/spk/build.ts`](src/lib/spk/build.ts) and hashes once per release with [`src/lib/spk/digest.ts`](src/lib/spk/digest.ts). Add the new upstream's host to the test mocks, so tests never reach the network.

## Scope

- Stable channels only. Tailscale's unstable channel lives at a separate URL, and Rex's preview versions (`1.1.0-preview.2`) are not numbers DSM can order against stable releases, so neither is served behind DSM's beta channel.
- DSM only, not SRM.
