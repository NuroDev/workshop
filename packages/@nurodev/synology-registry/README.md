# @nurodev/synology-registry

A package source for Synology Package Center, served from a Cloudflare Worker. You list the packages, and DSM installs and updates them itself.

## Setup

```bash
pnpm add @nurodev/synology-registry better-result
```

To work on the package inside this repository, run `pnpm install` at the repository root.

## Worker

```ts
// src/index.ts
import { createRegistry } from '@nurodev/synology-registry';

import { example } from '#/packages/example/index.ts';

export default createRegistry({
	packages: [example],
});
```

```ts
// cloudflare.config.ts
import { defineConfig } from 'cf/config';

import * as entrypoint from '#/index.ts' with { type: 'cf-worker' };

export default defineConfig({
	worker: {
		compatibilityDate: '2026-10-01',
		entrypoint,
		name: 'synology-registry',
	},
});
```

The registry needs no bindings and no secrets. The catalog lists the packages in the order of the array. In Package Center, add the Worker's URL under **Settings**, then **Package Sources**.

## Logs

The registry logs a failed package at `error` and a failed digest cache at `warning`. It logs through [LogTape](https://logtape.org) under the `synology-registry` category, and writes nothing until your Worker configures LogTape. To send the logs to Workers Logs, run `pnpm add @nurodev/workers-utils @logtape/logtape`, then call `createLogger` in `src/index.ts`.

```ts
import { createLogger } from '@nurodev/workers-utils/logger';

createLogger({
	category: 'synology-registry',
	loggers: {},
	lowestLevel: 'info',
});
```

## Link to an upstream `.spk`

An `UpstreamPackage` finds the `.spk` that its publisher serves for a device. DSM downloads it from there.

```ts
import type { UpstreamPackage } from '@nurodev/synology-registry';
import { Result } from 'better-result';

export const example: UpstreamPackage = {
	findRelease: async (device) => {
		if (device.family !== 'x86_64') return Result.ok(null);

		return Result.ok({
			url: `https://example.com/example-1.0.0-1-dsm${device.major}.spk`,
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

Return `Ok(null)` when the upstream has no build for the device, and an `Err` when the upstream fails. The content behind a release `url` must never change, because the registry caches its digest for a year.

## Build a `.spk`

A `BuiltPackage` builds the `.spk` itself, and the registry serves it at `/<id>/<build>/<filename>`. `findRelease` names the release that fits a device, and `openSpk` streams the bytes of a release that a link names.

```ts
import { DOWNLOAD_TIMEOUT_MS } from '@nurodev/synology-registry';
import type { BuiltPackage } from '@nurodev/synology-registry';

export const example: BuiltPackage = {
	findRelease: async (device) => {
		// Return `Ok({ build, filename, open, version })`, or `Ok(null)` for no build.
		// `open` returns `Ok({ body, size })`. Pass it `DOWNLOAD_TIMEOUT_MS` for downloads.
	},
	openSpk: async ({ build, filename }) => {
		// Return `Ok(null)` when the link is not the current release, so it is a `404`.
	},
	source: 'registry',
	// `icon`, `id` and `info` as above.
};
```

`build` must name the exact bytes of the `.spk`, such as a hash of everything in it, so a new release or a new layout gets a new link. `@nurodev/synology-registry/tar` exports the tar encoders that a `.spk` needs. Return a `SpkReadError` when a download has no body.

## How the registry works

Package Center sends a `GET` with a query, or a `POST` with the same parameters as a form. The registry reads `arch`, `major`, and `build`, and ignores the rest. A request without `arch` is a `400`. Without `major`, a `build` of 40000 or later means DSM 7, and anything else means DSM 6.

1. `arch` names the NAS platform, such as `apollolake`. The registry maps it to an arch family, such as `x86_64`, or to none.
2. Each package finds the release that fits the device, or none.
3. The registry streams each `.spk` through MD5, because DSM verifies a download against `md5` and `size`. It caches the digest for a year in the data center that computed it.

Each package's icon is served at `/<id>/<filename>`, and the catalog points its thumbnail there.

A device that no package fits gets `{ "packages": [] }`. If one package fails, the whole request is a `502`. DSM reads a missing entry as a package that no longer exists, so a partial catalog would hide its updates.
