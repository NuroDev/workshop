# API

## Exports

Everything is a re-export:

- From `@nanoflare/config`: `NanoflareConfigSchema`, `parseConfig`, `ConfigError`, `NanoflareConfig`, `NanoflareConfigInput`
- From `@nanoflare/cli`: `startDevServer`, `resolveEntry`, `BundleError`, `EntryNotFoundError`, `DevServer*` types
- From `@nanoflare/runtime`: `WorkerdRuntime`, `generateWorkerdConfig`, `resolveWorkerd`, `defaultCompatibilityDate`, error classes and types

Not re-exported: `@nanoflare/worker-entry` (internal component).

The re-export surface is guarded by `__tests__/exports.test.ts`; update its export lists when this file changes.

## Consumers

- [`examples/hello-worker`](../../../examples/hello-worker/) — zero-config `pnpm dev` plus a test driving `parseConfig` + `startDevServer` programmatically

## Bin

`nanoflare` → `bin/nanoflare.mjs` → `run()` from `@nanoflare/cli`.

## Usage

```ts
import { parseConfig, startDevServer } from 'nanoflare';

const config = parseConfig({ entry: 'src/index.ts', port: 0 });
if (config.isOk()) {
	const server = await startDevServer({ config: config.value });
}
```

## Build output

`dist/index.mjs` + `dist/index.d.mts`, ESM only, built with tsdown.
