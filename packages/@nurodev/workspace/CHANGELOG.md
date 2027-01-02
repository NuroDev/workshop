# @nurodev/workspace

## 0.4.1

### Patch Changes

- [#124](https://github.com/NuroDev/workshop/pull/124) [`50f1795`](https://github.com/NuroDev/workshop/commit/50f17955942fa4c5a76f510abd015677b2eeabbf) - Fix `forge clean` so that it deletes only the paths that a pattern matches. Before, a matched file or folder with `#`, `?`, `%2e%2e`, or a backslash in its name could make it delete a different path, even outside the workspace.

- [`7e87565`](https://github.com/NuroDev/workshop/commit/7e8756570e32857cbf1bcbf18c08b0a061a1462f) - Upgrade `gunshi` to version 1. `forge clean --dry-run=false` now deletes what the patterns match. Before, it did a dry run.

## 0.4.0

### Minor Changes

- [`45874ff`](https://github.com/NuroDev/workshop/commit/45874ffeb9ad40e81730878eb08a866ca03aaaa1) - Stop `vp.task.build` and `vp.task.astro('build')` from building the workspace dependencies first, because the `exports` that `vp.pack` writes point at source. If a dependency exports built files, pass its `task:build` in `dependsOn`. `vp.task.workspace.test` also builds up to 10 Workers at once.

- [`b415159`](https://github.com/NuroDev/workshop/commit/b41515987b7578a39e07ca25608d5ca2071b4b0c) - Run `task:test:coverage` of every workspace in its own process from `vp.task.workspace.test({ coverage: true })`, so an edit reruns only the workspaces that it affects. Each workspace now writes its own report and must meet the coverage thresholds alone. Every workspace needs a `task:test:coverage` task. The repository tests also skip `coverage` folders.

## 0.3.1

### Patch Changes

- [`4db9599`](https://github.com/NuroDev/workshop/commit/4db95998ea056572c943e9bb10f4c2b50e71c330) - Stop the `astro`, `build`, `pack`, `typecheck`, `typegen` and `workspace.knip` tasks from missing their cache on a fresh checkout. They no longer track the caches that tools keep for themselves, such as `tsconfig.tsbuildinfo`, `node_modules/.astro`, `node_modules/.mf` and the root `node_modules/.cache`. `astro` and `typecheck` also ignore `dist`, `typecheck` ignores `.cloudflare/output` and `.cloudflare/state`, and `workspace.knip` ignores `.astro` and `.cloudflare`.

## 0.3.0

### Minor Changes

- [`c107d85`](https://github.com/NuroDev/workshop/commit/c107d8505f6f22b78478ff4a8fd0c7d0b49fa115) - Remove the lint checks that `@durability/lint` already makes.
  
  The `cloudflare/durable-objects/no-unguarded-constructor-alarm` rule is gone, because `durability/no-alarm-changes-in-constructor` reports every alarm that a constructor sets, including one set after a `getAlarm()` check. The `cloudflare/workflows/no-side-effect-outside-step` rule is now `cloudflare/workflows/no-io-outside-step` and reports only I/O, because `durability/no-console-outside-step`, `durability/no-nondeterminism-outside-step` and `durability/deterministic-step-name` report logs, the clock and randomness. Delete a disable comment that names the removed rule, and update one that names the renamed rule.

## 0.2.0

### Minor Changes

- [`4f9ca86`](https://github.com/NuroDev/workshop/commit/4f9ca861c866ee671b3e6073664104b6bf14b20d) - Allow `import * as z from 'zod'` in the Oxlint preset.

- [`8a1747d`](https://github.com/NuroDev/workshop/commit/8a1747d7a2bdd10b26023d14ae50764ae3c0ea1c) - Add the `vite-plus/require-build-before-test` lint rule, and turn it on in the Oxlint preset. In a workspace that uses `@cloudflare/test-server`, it requires each `vp.task.test()` to depend on `task:build`, because the tests start the built Worker. Set its `buildTask` option when the build task has another name.

- [`87928a4`](https://github.com/NuroDev/workshop/commit/87928a4e7d42869d475f1f9f30326dae2218cf24) - Add two lint rules for assertions, and turn them on in the Oxlint preset. `test/require-expect-matcher` requires each `expect()` to take a value and end in a called matcher. `test/require-throw-message` requires `toThrow()` and `toThrowError()` to say which error they expect. They replace `vitest/valid-expect` and `vitest/require-to-throw-message`, which never reported an `expect` that a test takes from its context.

- [`964a3e3`](https://github.com/NuroDev/workshop/commit/964a3e33d7fef27dcb8b20a545c3bc04d56813cf) - Fix three more lint rules with `vp check --fix`: `require-constant-case`, `typescript/no-interface-prefix`, and `schema/require-schema-suffix`.

- [`79f1008`](https://github.com/NuroDev/workshop/commit/79f10088303a12a128ef4b74bf661f79b295e558) - Turn on eight more rules of `@durability/lint` in the Oxlint preset: `deterministic-step-name`, `no-alarm-changes-in-alarm-handler`, `no-alarm-changes-in-constructor`, `no-console-outside-step`, `no-nondeterminism-outside-step`, `no-zero-retries`, `transform-next-once`, and `workflow-await-promises`.

- [`19a3718`](https://github.com/NuroDev/workshop/commit/19a37189df424718dfed059445652fe8570612dc) - Report a value import of `discord-api-types` in `src`, because it bundles the whole package. Use `import type` instead.

- [`73433a9`](https://github.com/NuroDev/workshop/commit/73433a93bbccc8d27554390c4b5c2d4697705065) - Add the `no-restricted-export-imports` lint rule, and turn it on in the Oxlint preset to keep zod out of a `./client` export. It reports at the import and shows the chain of files from the export to that import. It replaces the zod check in `defineRepositoryTests`, which no longer looks at what a client loads.

- [`8b1e70d`](https://github.com/NuroDev/workshop/commit/8b1e70df90400deb769850c846ad78ce92f9cde2) - Add the `result/no-promise-catch` lint rule, and turn it on in the Oxlint preset. It reports a callback that handles a rejection, in `promise.catch()` or as the second argument of `promise.then()`. Also make `result/no-unwrap` check a file that imports `@nurodev/workers-utils/fetch` or `@nurodev/workers-utils/json`.

- [`f3956d5`](https://github.com/NuroDev/workshop/commit/f3956d584dc4f8c65a145dc095190dde0f3db933) - Add `vp.task.script`, a task helper that runs a file of the workspace with `node`.

- [`601568c`](https://github.com/NuroDev/workshop/commit/601568c16b8376be33fa32eb4ac3ea31ff052337) - Add two lint rules for a `vite.config.ts` that calls `cloudflareTest`, and turn them on in the Oxlint preset. `test/require-exported-test-class` requires the `main` file to export each Durable Object and Workflow class that the config binds. `test/require-binding-types` requires the bindings under `miniflare` and the names on `Cloudflare.Env` in `__tests__/env.d.ts` to be the same.

- [`3cee6d0`](https://github.com/NuroDev/workshop/commit/3cee6d0b57ded7a245f7a47e8d65270fb38d59cb) - Add two lint rules for `cloudflare.config.ts`, and turn them on in the Oxlint preset. `cloudflare/require-worker-name` requires a Worker to have the name of its folder. `cloudflare/require-env-example` requires `.env.example` to list exactly the secrets of the Worker. They replace the same two checks in `defineWorkerTests`.

- [`ade4cf0`](https://github.com/NuroDev/workshop/commit/ade4cf0a34f72e863a43043d47ed74042b5cf979) - Check in `defineWorkerTests` that each Worker has a `README.md`, its `build:<name>`, `deploy:<name>`, and `preview:<name>` scripts in the root `package.json`, and an entry in the `worker` matrix of `.github/workflows/ci.yml`. A script or an entry that names no Worker fails too.

- [`52f3253`](https://github.com/NuroDev/workshop/commit/52f325381c7ccfa36bad4eebeb95bf596968a2fa) - Add two lint rules for the secrets of a Worker, and turn them on in the Oxlint preset. `cloudflare/require-readme-secrets` requires the `README.md` beside a `cloudflare.config.ts` to name each secret. `cloudflare/require-test-secrets` requires a test that runs a Worker to give each secret a stand-in value, in `miniflare.bindings` of `cloudflareTest` or in `envOverrides` of `createTestServer`.

### Patch Changes

- [`42cab7c`](https://github.com/NuroDev/workshop/commit/42cab7cf6bdfb4cd13723595d75fc65015791dcb) - Find a dynamic `import()` of zod in the repository test that keeps zod out of a `./client` export.

## 0.1.0

### Minor Changes

- [#89](https://github.com/NuroDev/workshop/pull/89) [`3f7a03f`](https://github.com/NuroDev/workshop/commit/3f7a03f7245e6a7ce8a22eeec77a9c8808187689) - First release. Shared tooling for a Vite+ monorepo: task helpers, Oxfmt and Oxlint presets, test helpers, the `nurodev` lint plugin, the `forge` CLI, and a base `tsconfig`.
