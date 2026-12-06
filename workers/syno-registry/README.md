# Synology Registry Worker

Serves [Tailscale's package registry](https://pkgs.tailscale.com/stable/) as a Synology Package Center package source, so DSM installs and updates Tailscale itself instead of you downloading an `.spk` by hand.

Synology's own Tailscale package is abandoned, and Tailscale's registry is a plain file listing that Package Center cannot read. This Worker translates one into the other on request.

## Setup

```bash
pnpm --filter @workers/syno-registry dev
```

Deploy it, then in DSM:

1. In **Package Center**, open **Settings**, then **Package Sources**, and choose **Add**. Use any name and the Worker's URL (`https://syno-registry.<subdomain>.workers.dev`).
2. In **Package Center**, open **Settings**, then **General**, and set **Trust Level** to **Any publisher**. Tailscale's sideload packages carry no Synology signature, and DSM 7 offers third-party sources no way to supply a keyring.

Tailscale then appears under the **Community** tab, and DSM reports new releases like any other package.

## How it works

Package Center asks a source for a catalog with a `GET` (or form `POST`) carrying the device's platform and firmware:

```
?arch=apollolake&major=7&minor=2&build=72806&language=enu&package_update_channel=stable
```

The Worker answers with the one package that fits:

1. `arch` is the NAS _platform_; Tailscale names its packages after the generic architecture it built for, so [`src/lib/arch.ts`](src/lib/arch.ts) maps between them (`apollolake` to `x86_64`, `rtd1296` to `armv8`).
2. `major` (or `build`, when `major` is absent) picks the `dsm6` or `dsm7` package out of Tailscale's index.
3. `link` points straight at `pkgs.tailscale.com`, so the download never passes through this Worker.
4. Package Center verifies the download against the catalog's `md5`, which Tailscale does not publish, so the Worker streams the package once per release to hash it and caches the result.

A platform Tailscale ships nothing for (PowerPC, say) gets an empty catalog; an unreadable upstream index gets a `502`, so DSM reports an error rather than silently dropping the package.

## Scope

- Stable channel only. Tailscale's unstable channel lives at a separate URL and is not served.
- DSM only, not SRM.
