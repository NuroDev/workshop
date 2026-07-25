# API

## Exports

| Export                       | Kind     | Description                                                                                                         |
| ---------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------- |
| `WorkerdRuntime.start(opts)` | static   | `Promise<Result<WorkerdRuntime, WorkerdError>>`; spawns `workerd serve` and resolves when the HTTP socket listens   |
| `WorkerdRuntime#url`         | getter   | Base `URL` of the HTTP socket                                                                                       |
| `WorkerdRuntime#port`        | getter   | Actual listening port (resolved even for ephemeral `0`)                                                             |
| `WorkerdRuntime#exited`      | getter   | `Promise<number \| null>` resolved on process exit                                                                  |
| `WorkerdRuntime#dispose()`   | method   | SIGKILL + await exit                                                                                                |
| `generateWorkerdConfig`      | function | Renders text-format capnp config from workers + socket options                                                      |
| `escapeCapnpText`            | function | Escapes a string for capnp text literals                                                                            |
| `resolveWorkerd`             | function | `Result<ResolvedWorkerd, WorkerdResolveError>`: binary path, compat date, version                                   |
| `defaultCompatibilityDate`   | function | Binary's compat date capped at today                                                                                |
| `HTTP_SOCKET_NAME`           | const    | `'http'`, the single socket name in generated configs                                                               |
| Error classes                | classes  | `WorkerdResolveError`, `WorkerdSpawnError`, `WorkerdAddressInUseError`, `WorkerdStartupError`; union `WorkerdError` |

## Runtime options

`WorkerdRuntimeOptions`: `config` (capnp text, required), `binaryPath?`, `host?` (must match the config's socket address), `onStdoutLine?` / `onStderrLine?` (default to console).

## Config generation

`generateWorkerdConfig({ address, entryService, workers })` where each worker has `name`, `compatibilityDate`, `modules` (first = main, `esModule` source inlined), optional `compatibilityFlags` and service `bindings`.

## Consumers

- `@nanoflare/cli` — `startDevServer` generates a two-service config (entry worker + user worker) and restarts the runtime on rebuilds
- `nanoflare` — re-exports everything

## Build output

`dist/index.mjs` + `dist/index.d.mts`, ESM only, built with tsdown.
