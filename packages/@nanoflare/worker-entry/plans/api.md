# API

## Exports

| Export                 | Kind  | Description                                                    |
| ---------------------- | ----- | -------------------------------------------------------------- |
| `entryWorkerModule`    | const | `{ name: 'nanoflare-entry.mjs', esModule: '<source>' }`        |
| `WorkerEntryModule`    | type  | Shape of a module ready for embedding into a workerd config    |
| `USER_SERVICE_BINDING` | const | `'USER'`, the service binding the entry worker proxies through |

## Behaviour

The worker's `fetch` handler awaits `env.USER.fetch(request)`, logs one line per request (`METHOD /path status (ms)`) via `console.log` (which workerd surfaces on stdout), and returns the response untouched.

## Consumers

- `@nanoflare/cli` — `startDevServer` registers this module as the `nanoflare:entry` service, bound to `user:<name>`

## Build output

`dist/index.mjs` + `dist/index.d.mts`, ESM only, built with tsdown.
