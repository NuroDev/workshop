# API

## Exports

| Export                          | Kind     | Description                                                            |
| ------------------------------- | -------- | ---------------------------------------------------------------------- |
| `runTestFileInWorkerd(options)` | function | Bundle a test file with the harness, run it in workerd, return results |
| `RunTestFileOptions`            | type     | `{ entry, cwd?, compatibilityFlags? }`                                 |
| `createHarnessSource(path)`     | function | Generates the harness entry module for a test file                     |
| `HarnessRunResult`              | type     | `{ results: Array<HarnessTestResult> }`                                |
| `HarnessTestResult`             | type     | `{ name, state, error? }` — `name` includes enclosing suites           |
| `TestRunError`                  | class    | Tagged error carrying the failing `stage`                              |

## How a run works

1. Generate a harness module importing the test file by absolute path.
2. Bundle harness + test file in **one** pass (`@nanoflare/bundle`), giving a single self-contained module with one `@vitest/runner` instance.
3. Serve it in workerd (`@nanoflare/runtime`) with `nodejs_compat`.
4. `fetch` the worker; the harness runs `startTests` and returns a flat result list.
5. Dispose the runtime and remove the temporary harness directory.

## Not yet implemented

The Vitest plugin. It will set `project.config.poolRunner` and `pool` from a `configureVitest` hook, with a `PoolWorker` (`start`/`stop`/`send`/`on`/`off`/`deserialize`) driving the flow above. See [roadmap](./roadmap.md).

## Build output

`dist/index.mjs` + `dist/index.d.mts`, ESM only, built with tsdown.
