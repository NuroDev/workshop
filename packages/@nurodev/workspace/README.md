# @nurodev/workspace

Shared tooling for a [Vite+](https://viteplus.dev/) monorepo: task helpers, Oxfmt and Oxlint presets, a shared test config, the `nurodev` lint plugin, and a base `tsconfig`.

## Setup

```bash
pnpm add -D @nurodev/workspace vite-plus
```

`vite-plus` is a peer dependency. To work on the package inside this repository, run `pnpm install` at the repository root.

## Exports

| Export                             | Contents                                                              |
| ---------------------------------- | --------------------------------------------------------------------- |
| `@nurodev/workspace/vite-plus`     | `task` and `test` helpers, and `coverage`, `oxfmt`, `oxlint` presets  |
| `@nurodev/workspace/forge`         | `forge(argv)`, which runs the `forge` CLI                             |
| `@nurodev/workspace/forge/clean`   | `clean()`, the function behind `forge clean`, and its errors          |
| `@nurodev/workspace/oxlint/plugin` | The `nurodev` Oxlint plugin                                           |
| `@nurodev/workspace/tsconfig.json` | The base `tsconfig`, strict, with `@total-typescript/ts-reset` loaded |

The root export `@nurodev/workspace` is empty. Import from a subpath.

## Usage

### Root config

The root `vite.config.ts` applies the format and lint presets to the whole repository, and defines the `workspace:*` tasks that act on every workspace.

```ts
import { oxfmt, oxlint, task } from '@nurodev/workspace/vite-plus';
import { defineConfig } from 'vite-plus';

export default defineConfig({
	fmt: oxfmt,
	lint: {
		env: oxlint.env,
		extends: [oxlint],
		ignorePatterns: oxlint.ignorePatterns,
	},
	run: {
		tasks: {
			'workspace:build': task.workspace.build(),
			'workspace:check': task.workspace.check(),
			'workspace:test': task.workspace.test(),
		},
	},
});
```

`task.workspace` has `build`, `check`, `dev`, `format`, `lint`, `test`, `typecheck`, and `typegen`.

The `oxlint` preset extends [`@cloudflare/oxlint-config`](https://github.com/cloudflare/oxlint-config), loads the `nurodev` plugin and some rules of [`@durability/lint`](https://durability.build/lint/), turns on type-aware linting, and fails on warnings.

### Workspace config

Each workspace defines its `task:*` tasks with the `task` helpers, and its test project with the `test` helper.

```ts
import { task, test } from '@nurodev/workspace/vite-plus';
import { defineConfig } from 'vite-plus';

import pkg from '#/package.json' with { type: 'json' };

export default defineConfig({
	run: {
		tasks: {
			'task:build': task.pack(),
			'task:test': task.test(),
			'task:test:coverage': task.test({ coverage: true }),
			'task:typecheck': task.typecheck(),
		},
	},
	test: test(pkg),
});
```

`test` names the project after the package, runs `__tests__/**/*.test.ts`, and requires 100% coverage of `src`. Pass other Vitest options as the second argument, such as `test(pkg, { isolate: false })`.

`task` has `build`, `deploy`, `dev`, `pack`, `preview`, `test`, `typecheck`, and `typegen`. Use `pack` for a library and `build` for a Worker or app. Every helper accepts `dependsOn`, appended to its own dependencies. The build helpers already depend on `task:build` of the workspace's own workspace dependencies.

### TypeScript

```json
{
	"extends": "@nurodev/workspace/tsconfig.json",
	"include": ["src", "*.config.ts"]
}
```

The base config is strict, sets `noUncheckedIndexedAccess`, and does not emit. With `@total-typescript/ts-reset` loaded, `JSON.parse` returns `unknown`.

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

The `nurodev` plugin's rules live in [`src/oxlint/rules`](./src/oxlint/rules), and [`src/oxlint/plugin.ts`](./src/oxlint/plugin.ts) lists them. They cover `better-result` usage, schema conventions, Durable Object pitfalls, Cloudflare config, disable comments, and test config. The `oxlint` preset turns them on, some only for the files they apply to.
