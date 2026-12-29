# @nurodev/workspace

Shared tooling for a [Vite+](https://viteplus.dev/) monorepo: task helpers, Oxfmt and Oxlint presets, a shared test config, the `nurodev` lint plugin, and a base `tsconfig`.

## Setup

```bash
pnpm add -D @nurodev/workspace vite-plus
```

`vite-plus` is a peer dependency. To work on the package inside this repository, run `pnpm install` at the repository root.

## Exports

| Export                             | Contents                                                                               |
| ---------------------------------- | -------------------------------------------------------------------------------------- |
| `@nurodev/workspace/vite-plus`     | `pack`, `task` and `test` helpers, and `coverage`, `oxfmt`, `oxlint`, `staged` presets |
| `@nurodev/workspace/cloudflare`    | `compatibilityDate`, the one date that every Worker runs on                            |
| `@nurodev/workspace/forge`         | `forge(argv)`, which runs the `forge` CLI                                              |
| `@nurodev/workspace/forge/clean`   | `clean()`, the function behind `forge clean`, and its errors                           |
| `@nurodev/workspace/oxlint/plugin` | The `nurodev` Oxlint plugin                                                            |
| `@nurodev/workspace/testing`       | `defineRepositoryTests`, `defineWorkerTests`, and the `dedent` tag                     |
| `@nurodev/workspace/tsconfig.json` | The base `tsconfig`, strict, with `@total-typescript/ts-reset` loaded                  |

The root export `@nurodev/workspace` is empty. Import from a subpath.

## Usage

### Root config

The root `vite.config.ts` applies the format and lint presets to the whole repository, and defines the `workspace:*` tasks that act on every workspace.

```ts
import * as vp from '@nurodev/workspace/vite-plus';
import { defineConfig } from 'vite-plus';

export default defineConfig({
	fmt: vp.oxfmt,
	lint: {
		env: vp.oxlint.env,
		extends: [vp.oxlint],
		ignorePatterns: vp.oxlint.ignorePatterns,
	},
	run: {
		tasks: {
			'workspace:build': vp.task.workspace.build(),
			'workspace:check': vp.task.workspace.check(),
			'workspace:test': vp.task.workspace.test(),
		},
	},
	staged: vp.staged,
});
```

`vp.task.workspace` has `build`, `check`, `dev`, `format`, `knip`, `lint`, `setWatchPaths`, `test`, `typecheck`, and `typegen`. The `knip` task needs `knip` installed in the root.

The `oxlint` preset extends [`@cloudflare/oxlint-config`](https://github.com/cloudflare/oxlint-config), loads the `nurodev` plugin and some rules of [`@durability/lint`](https://durability.build/lint/), turns on type-aware linting, and fails on warnings.

The `staged` preset runs `vp check --fix` on the staged files. Git runs it before each commit only when `.vite-hooks/pre-commit` contains `vp staged`, and `vp config --hooks` has installed the hooks.

### Workspace config

Each workspace defines its `task:*` tasks with the `vp.task` helpers, its test project with `vp.test`, and a library its build with `vp.pack`.

```ts
import * as vp from '@nurodev/workspace/vite-plus';
import { defineConfig } from 'vite-plus';

export default defineConfig({
	pack: vp.pack({
		entry: { index: 'src/index.ts' },
	}),
	run: {
		tasks: {
			'task:build': vp.task.pack(),
			'task:test': vp.task.test(),
			'task:test:coverage': vp.task.test({ coverage: true }),
			'task:typecheck': vp.task.typecheck(),
		},
	},
	test: vp.test(),
});
```

`vp.test` runs `__tests__/**/*.test.ts` and requires 100% coverage of `src`. Vitest names the project after the workspace's `package.json`. Pass other Vitest options as an argument, such as `vp.test({ isolate: false })`.

`vp.pack` builds a clean ESM bundle with declarations, and writes its `exports` to the `package.json`, pointing at `src` in development. Pass `entry`, `deps`, and other options as an argument. `exports` options, such as `bin`, merge into the shared ones.

`vp.task` has `astro`, `build`, `deploy`, `dev`, `pack`, `preview`, `script`, `setWatchPaths`, `test`, `testVisual`, `typecheck`, and `typegen`. Use `pack` for a library, `astro` for an Astro app, and `build` for any other Worker or app. `script` runs a file of the workspace with `node`, such as `vp.task.script({ file: 'scripts/seed.ts' })`. Every helper accepts `dependsOn`, appended to its own dependencies. `pack` already depends on `task:build` of the workspace's own workspace dependencies. `astro` and `build` do not, because the `exports` that `vp.pack` writes point at source. If a dependency exports built files, pass its `task:build` in `dependsOn`.

`vp.task.test` runs the test files in one worker, because every worker loads the module graph again. Pass `maxWorkers` where the tests take longer to run than their modules take to load. The root `workspace:test` runs every `task:test` at once.

### Build watch paths

No config file can hold the [build watch paths](https://developers.cloudflare.com/workers/ci-cd/builds/build-watch-paths/) of a Worker, so `vp.task.setWatchPaths` sets them with the [`cf` CLI](https://developers.cloudflare.com/cf/). A Worker watches its own folder, every workspace package that it depends on, directly or not, and the root config files.

```ts
'task:set-watch-paths': vp.task.setWatchPaths({ configUrl: import.meta.url }),
```

The task replaces the included paths for production and for new Previews, and changes no other build setting. An existing Preview keeps its paths. Pass `--dry-run` to print the request without sending it.

It needs a pnpm workspace, `jq`, a signed-in `cf`, and a Worker that is connected to Workers Builds.

### TypeScript

```json
{
	"extends": "@nurodev/workspace/tsconfig.json",
	"include": ["src", "*.config.ts"]
}
```

The base config is strict, sets `noUncheckedIndexedAccess`, and does not emit. With `@total-typescript/ts-reset` loaded, `JSON.parse` returns `unknown`.

### Repository tests

The repository tests check what a lint rule cannot see, such as versions in each `package.json`, published exports, and a Worker that has no `cloudflare.config.ts`. Call them from one test file and pass the repository root.

```ts
import { defineRepositoryTests, defineWorkerTests } from '@nurodev/workspace/testing';

const root = new URL('../', import.meta.url);

await defineRepositoryTests({ root, workspaces: '{packages,workers}/**' });
await defineWorkerTests({ root, workers: 'workers/*' });
```

Skip `defineWorkerTests` in a repository without Workers. The globs are relative to the root.

`defineWorkerTests` requires each Worker to have a `README.md`, a `build:<name>`, `deploy:<name>`, and `preview:<name>` script in the root `package.json`, and an entry in the `worker` matrix of `.github/workflows/ci.yml`. A script or an entry that names no Worker fails too.

The `dedent` template tag strips the blank first and last lines of a snippet and the indentation its lines share, so a test can indent inline code to match the file around it.

### Forge

The `forge` command collects the package's CLI tools as subcommands. `forge --help` lists them.

#### `forge clean`

`forge clean` deletes what each glob pattern matches, like `rimraf`, but in every pnpm workspace at once. Quote each pattern so the shell does not expand it. A pattern does not match inside `node_modules`.

```json
{
	"scripts": {
		"clean": "forge clean '{coverage,dist,node_modules}' '**/*.tsbuildinfo'"
	}
}
```

Beside a `pnpm-workspace.yaml`, it matches the patterns in every workspace. Beside only a `package.json`, it matches them in that package. Anywhere else, or without a pattern, it exits with an error.

`--dry-run` prints the matched paths, one per line, and deletes nothing. `forge clean --help` lists the options.

To clean from code, import `clean` from `@nurodev/workspace/forge/clean`. It returns a `Result` with the matched paths, or a `ProjectNotFoundError`, `WorkspaceListError`, or `RemoveError`.

```ts
import { pathToFileURL } from 'node:url';

import { clean } from '@nurodev/workspace/forge/clean';

const result = await clean(pathToFileURL(`${process.cwd()}/`), ['dist'], {
	dryRun: true,
});
```

### Lint rules

The `nurodev` plugin's rules live in [`src/oxlint/rules`](./src/oxlint/rules), and [`src/oxlint/plugin.ts`](./src/oxlint/plugin.ts) lists them. They cover `better-result` usage, schema conventions, Durable Object pitfalls, Cloudflare config, the secrets of a Worker, what a package export loads, disable comments, assertions, and test config. The `oxlint` preset turns them on, some only for the files they apply to.
