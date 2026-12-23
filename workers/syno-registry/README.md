# @workers/syno-registry

A package source for Synology Package Center, so that DSM installs and updates third-party packages itself.

It offers two packages.

- [Tailscale](https://pkgs.tailscale.com/stable/) publishes `.spk` files but no package source. DSM downloads each one straight from Tailscale.
- [Rex](https://www.superlogical.com/rex) publishes no `.spk`. The registry builds one around each Linux release and serves it. The package puts `rex` and `rex-open` on the `PATH` of a DSM 7 NAS on `x86_64` or `armv8`. It does not start a Rex server.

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
2. Open **Settings**, then **Package Sources**, and select **Add**. Enter any name, and `https://syno-registry.<subdomain>.workers.dev` as the location.

The packages appear under the **Community** tab.

## How it works

Package Center sends a `GET` with a query, or a `POST` with the same parameters as a form. The registry reads `arch`, `major`, and `build`, and ignores the rest.

1. `arch` names the NAS platform, such as `apollolake`. `src/lib/platform.ts` maps it to an arch family, such as `x86_64`.
2. Each package finds the release that fits the device, or none.
3. The registry streams each `.spk` through MD5, because DSM verifies a download against `md5` and `size`. It caches the digest for a year in the data center that computed it.

A built `.spk` lives at `/<id>/<build>/<filename>`. `<build>` names its exact bytes, so a new release or a new layout gets a new link, and an old link is a `404`. Rex's `.spk` wraps the upstream `.tar.gz` byte for byte as `package.tgz`, and fails the download when the archive misses the release's SHA-256.

A device that no package fits gets `{ "packages": [] }`. If one package fails, the whole request is a `502`. DSM reads a missing entry as a package that no longer exists, so a partial catalog would hide its updates.

## Add a package

A package is a folder in `src/packages`. It knows only its upstream. The registry adds the thumbnail URL, the digest, and the caching. An `UpstreamPackage` links to its publisher's `.spk`, as below. A `BuiltPackage` builds its own, as `src/packages/rex` does.

1. Create `src/packages/<id>/index.ts` with a `RegistryPackage`, and put its icon beside it.

    ```ts
    export const example: UpstreamPackage = {
    	findRelease: async (device) => {
    		if (device.family !== 'x86_64') return Result.ok(null);

    		return Result.ok({
    			url: 'https://example.com/example-1.0.0-1.spk',
    			version: '1.0.0-1',
    		});
    	},
    	icon: { body: icon, contentType: 'image/svg+xml', filename: 'icon.svg' },
    	id: 'example',
    	info: {
    		// The same values as the `INFO` file in the `.spk`.
    	},
    	source: 'upstream',
    };
    ```

2. Put its Zod schemas in `src/packages/<id>/schemas`.
3. Add it to `PACKAGES` in `src/packages/index.ts`. The catalog keeps that order.

Return `Ok(null)` when the upstream has no build for the device, and an `Err` when the upstream fails. The content behind a release `url` must never change, because its digest is cached.

## Scope

- The stable channels of Tailscale and Rex only.
- Rex on DSM 7 only, which runs a package as its own user.
- DSM only, not the SRM of Synology routers.
