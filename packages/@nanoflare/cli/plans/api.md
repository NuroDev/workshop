# API

## CLI

`nanoflare dev [entry]` with flags `--name`, `--host`, `--port` (0 = ephemeral), `--compat-date`, `--compat-flags` (comma-separated). When `entry` is omitted, the first existing of `src/index.ts`, `src/index.js`, `index.ts`, `index.js` is used.

## Exports

| Export                     | Kind     | Description                                                                                                                 |
| -------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------- |
| `main`                     | const    | Root citty command (`dev` subcommand)                                                                                       |
| `run`                      | function | `createMain(main)`; used by both bin shims                                                                                  |
| `startDevServer(options)`  | function | `Promise<Result<DevServer, DevServerError>>`                                                                                |
| `DevServer`                | type     | `{ url: URL; dispose(): Promise<void> }`                                                                                    |
| `DevServerOptions`         | type     | `{ config, cwd?, onEvent?, outDir? }`                                                                                       |
| `DevServerEvent`           | type     | `bundle-start` / `bundle-end` / `bundle-error` / `ready` / `reload` / `runtime-error` / `runtime-stdout` / `runtime-stderr` |
| `BundleError`              | class    | Rolldown failure as a `TaggedError`                                                                                         |
| `resolveEntry`             | function | Explicit entry validation or zero-config candidate probing                                                                  |
| `EntryNotFoundError`       | class    | Carries the probed candidates                                                                                               |
| `DEFAULT_ENTRY_CANDIDATES` | const    | Probe order for zero-config entry detection                                                                                 |

## Bundle output

Written to `outDir` (default `<cwd>/.nanoflare/<name>/entry.mjs`, gitignored at the repo root); the dev server reads the file back and inlines it into the workerd config.

## Consumers

- `nanoflare` — re-exports the dev-server API; its bin calls `run`

## Build output

`dist/index.mjs` + `dist/index.d.mts` plus the `bin/` shim, ESM only, built with tsdown.
