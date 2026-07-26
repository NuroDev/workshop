# API

## Exports

| Export                   | Kind     | Description                                                                                          |
| ------------------------ | -------- | ---------------------------------------------------------------------------------------------------- |
| `cf`                     | const    | Resource namespace; currently `{ worker }`                                                           |
| `worker(options)`        | function | Declares a worker; returns a workerd handler carrying its config                                     |
| `getWorkerDefinition(x)` | function | Reads the config off a declared worker, else `undefined`                                             |
| `isNanoflareWorker(x)`   | function | Type guard for a declared worker                                                                     |
| `WORKER_DEFINITION`      | const    | `Symbol.for('nanoflare.worker-definition')`                                                          |
| Types                    | types    | `WorkerOptions`, `WorkerDefinition`, `NanoflareWorker`, `WorkerFetchHandler`, `ExecutionContextLike` |

## Usage

```ts
import { cf } from 'nanoflare';

export default cf.worker({
	bindings: { GREETING: { text: 'hei' } },
	compatibilityDate: '2026-06-01',
	fetch: () => Response.json({ ok: true }),
	name: 'my-worker',
});
```

The result is simultaneously a valid workerd `export default` (it carries
`fetch`) and a description of the worker for nanoflare's tooling.

## Consumers

- `nanoflare` — re-exports `cf` and the declaration API from its root

## Build output

`dist/index.mjs` + `dist/index.d.mts`, ESM only, built with tsdown.
