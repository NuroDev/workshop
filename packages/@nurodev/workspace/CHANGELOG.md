# @nurodev/workspace

## 0.2.0

### Minor Changes

- [`7d6fdde`](https://github.com/NuroDev/workshop/commit/7d6fdde8a7a34665e759e4f14d2af02e69f467e6) - Allow `import * as z from 'zod'` in the Oxlint preset.

- [`7192685`](https://github.com/NuroDev/workshop/commit/71926859e747d2777970a0a88fd6c5d9184d6ba5) - Add the `vite-plus/require-build-before-test` lint rule, and turn it on in the Oxlint preset. In a workspace that uses `@cloudflare/test-server`, it requires each `vp.task.test()` to depend on `task:build`, because the tests start the built Worker. Set its `buildTask` option when the build task has another name.

- [`195d5fb`](https://github.com/NuroDev/workshop/commit/195d5fb0dfc8e0a0f7049f1bedb0c6366243b717) - Add two lint rules for assertions, and turn them on in the Oxlint preset. `test/require-expect-matcher` requires each `expect()` to take a value and end in a called matcher. `test/require-throw-message` requires `toThrow()` and `toThrowError()` to say which error they expect. They replace `vitest/valid-expect` and `vitest/require-to-throw-message`, which never reported an `expect` that a test takes from its context.

- [`e250850`](https://github.com/NuroDev/workshop/commit/e250850b144271cd7882cd69141f9c3ea3edc39f) - Fix three more lint rules with `vp check --fix`: `require-constant-case`, `typescript/no-interface-prefix`, and `schema/require-schema-suffix`.

- [`e19a2fe`](https://github.com/NuroDev/workshop/commit/e19a2fe4219cb8d35e3238f99b67406093901eea) - Turn on eight more rules of `@durability/lint` in the Oxlint preset: `deterministic-step-name`, `no-alarm-changes-in-alarm-handler`, `no-alarm-changes-in-constructor`, `no-console-outside-step`, `no-nondeterminism-outside-step`, `no-zero-retries`, `transform-next-once`, and `workflow-await-promises`.

- [`cb09a30`](https://github.com/NuroDev/workshop/commit/cb09a30f0e6efa0376a2558b64c6c771cd774737) - Report a value import of `discord-api-types` in `src`, because it bundles the whole package. Use `import type` instead.

- [`15ca82b`](https://github.com/NuroDev/workshop/commit/15ca82b83a22ebf1d479beab81e4dd3bf7b00107) - Add the `no-restricted-export-imports` lint rule, and turn it on in the Oxlint preset to keep zod out of a `./client` export. It reports at the import and shows the chain of files from the export to that import. It replaces the zod check in `defineRepositoryTests`, which no longer looks at what a client loads.

- [`be26cff`](https://github.com/NuroDev/workshop/commit/be26cfff351223bb03bd8f9c079390195db3e317) - Add the `result/no-promise-catch` lint rule, and turn it on in the Oxlint preset. It reports a callback that handles a rejection, in `promise.catch()` or as the second argument of `promise.then()`. Also make `result/no-unwrap` check a file that imports `@nurodev/workers-utils/fetch` or `@nurodev/workers-utils/json`.

- [`e9931b9`](https://github.com/NuroDev/workshop/commit/e9931b9b7da21abd62d683dee2c6628e5603f865) - Add `vp.task.script`, a task helper that runs a file of the workspace with `node`.

- [`2155674`](https://github.com/NuroDev/workshop/commit/21556742531d3fc3617fbf42ec26fd00c6df0bbd) - Add two lint rules for a `vite.config.ts` that calls `cloudflareTest`, and turn them on in the Oxlint preset. `test/require-exported-test-class` requires the `main` file to export each Durable Object and Workflow class that the config binds. `test/require-binding-types` requires the bindings under `miniflare` and the names on `Cloudflare.Env` in `__tests__/env.d.ts` to be the same.

- [`ba3de60`](https://github.com/NuroDev/workshop/commit/ba3de608acadc9f03f9f3c290c933a52d7b29130) - Add two lint rules for `cloudflare.config.ts`, and turn them on in the Oxlint preset. `cloudflare/require-worker-name` requires a Worker to have the name of its folder. `cloudflare/require-env-example` requires `.env.example` to list exactly the secrets of the Worker. They replace the same two checks in `defineWorkerTests`.

- [`e3a6042`](https://github.com/NuroDev/workshop/commit/e3a6042bb080266180ec4866ba8c79977682bd08) - Check in `defineWorkerTests` that each Worker has a `README.md`, its `build:<name>`, `deploy:<name>`, and `preview:<name>` scripts in the root `package.json`, and an entry in the `worker` matrix of `.github/workflows/ci.yml`. A script or an entry that names no Worker fails too.

- [`39b62ae`](https://github.com/NuroDev/workshop/commit/39b62ae81f98ccc12698edef1a6c6ee85c964aae) - Add two lint rules for the secrets of a Worker, and turn them on in the Oxlint preset. `cloudflare/require-readme-secrets` requires the `README.md` beside a `cloudflare.config.ts` to name each secret. `cloudflare/require-test-secrets` requires a test that runs a Worker to give each secret a stand-in value, in `miniflare.bindings` of `cloudflareTest` or in `envOverrides` of `createTestServer`.

### Patch Changes

- [`230af05`](https://github.com/NuroDev/workshop/commit/230af0579ec338b9e8be01de59b479330e1f4c3f) - Find a dynamic `import()` of zod in the repository test that keeps zod out of a `./client` export.

## 0.1.0

### Minor Changes

- [#89](https://github.com/NuroDev/workshop/pull/89) [`e48d209`](https://github.com/NuroDev/workshop/commit/e48d209743a2ea03251c19ca4da8e69731a6b883) - First release. Shared tooling for a Vite+ monorepo: task helpers, Oxfmt and Oxlint presets, test helpers, the `nurodev` lint plugin, the `forge` CLI, and a base `tsconfig`.
