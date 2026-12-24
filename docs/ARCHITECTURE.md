# Architecture

What lives in this repository, how the parts depend on each other, and why the tooling is shaped the way it is. For how to write code here, read [CONVENTIONS.md](./CONVENTIONS.md). For how tests run, read [TESTING.md](./TESTING.md). For the steps of a common change, read [DEVELOPMENT.md](./DEVELOPMENT.md).

## Workspaces

`pnpm-workspace.yaml` defines three workspace globs: `packages/*`, `packages/@nurodev/*`, and `workers/*`. Seven workspaces exist today.

The three packages are published to npm.

- [`@nurodev/workspace`](../packages/@nurodev/workspace) is the shared tooling: task helpers, format and lint presets, the `nurodev` lint plugin, the repository tests, the base `tsconfig`, and the `forge` CLI. Every other workspace depends on it.
- [`@nurodev/workers-utils`](../packages/@nurodev/workers-utils) is a library for Workers: `safeFetch`, `safeJsonParse`, `createLogger`, `createIdFactory`, and typed Queue and Cron Trigger controllers.
- [`@nurodev/durable-discord-presence`](../packages/@nurodev/durable-discord-presence) is a Durable Object that holds a Discord Gateway session and serves live presence, with a Worker and a browser client. It depends on `@nurodev/workers-utils`.

The four Workers are private and deploy to Cloudflare.

- [`@workers/cf-careers-forwarder`](../workers/cf-careers-forwarder) is a Workflow that posts new Cloudflare Trust & Safety roles in London to Discord. It depends on `@nurodev/workers-utils`.
- [`@workers/syno-registry`](../workers/syno-registry) is a package source for Synology Package Center. It depends on `@nurodev/workers-utils`.
- [`@workers/discord-presence`](../workers/discord-presence) hosts `@nurodev/durable-discord-presence`. Its `src/index.ts` is one re-export.
- [`@workers/pds`](../workers/pds) is an AT Protocol Personal Data Server. Its `src/index.ts` re-exports the third-party `@getcirrus/pds`.

Each workspace has a README that documents its own API, setup, secrets, and operations. These docs do not repeat them.

## Layout of a workspace

Every workspace has the same shape.

```text
<workspace>/
	__tests__/              tests, with their own tsconfig.json
	src/
	package.json            scripts, the #/ import aliases, catalog versions
	tsconfig.json           src and the config files
	vite.config.ts          tasks, test project, and build
	cloudflare.config.ts    Workers only
	.env.example            Workers only
```

## One toolchain: Vite+

[Vite+](https://viteplus.dev/) (`vp`) bundles the formatter (Oxfmt), the linter (Oxlint), the test runner (Vitest), the library bundler (tsdown), and a task runner. Run `pnpm exec vp --version` to see the bundled versions.

Import the Vite+ entry, never the bundled tool. Tests import `vite-plus/test`, not `vitest`. The lint rule `vite-plus/prefer-vite-plus-imports` reports the wrong import.

The `tools` catalog pins `vite-plus`, `vite`, `vitest`, `@vitest/coverage-v8`, and `tsrs` to exact versions, because each must match the version that Vite+ bundles. A repository test fails on a mismatch.

## Tasks

A `package.json` script never runs a tool directly. Each script runs a Vite+ task, and the task is defined under `run.tasks` in a `vite.config.ts`.

- A `task:*` task belongs to one workspace, such as `task:build` and `task:typecheck`.
- A `workspace:*` task belongs to the root [`vite.config.ts`](../vite.config.ts) and acts on the whole repository. Most run the same `task:*` name in every workspace, so a workspace takes part by defining that name.

A `vite.config.ts` imports the shared tooling as a namespace, `import * as vp from '@nurodev/workspace/vite-plus'`. A workspace builds its task definitions with the `vp.task.*` helpers in [`tasks.ts`](../packages/@nurodev/workspace/src/vite-plus/tasks.ts). The root builds its own with the `vp.task.workspace.*` helpers in [`workspace-tasks.ts`](../packages/@nurodev/workspace/src/vite-plus/workspace-tasks.ts). A helper owns the command, the cache setting, and the dependency order. To change how every workspace builds or typechecks, change the helper.

Three ordering rules live in the helpers.

- `vp.task.build()` and `vp.task.pack()` depend on `task:build` of the workspace's own workspace dependencies. Vite+ therefore builds a shared package before the workspace that imports it.
- `vp.task.deploy()` depends on `task:build` and `task:typecheck`.
- `workspace:check` depends on `workspace:typecheck`, and `workspace:test` builds every Worker before it runs the tests.

Vite+ caches a task and replays its output when the inputs did not change. A helper sets `cache: false` on the tasks that must always run: dev servers, watch modes, deploys, `workspace:format`, and `workspace:lint`. To find why a cached task missed, run `vp run --dry-run --json <task>`.

## The shared tooling package

`@nurodev/workspace` is the single source of tooling configuration. Its exports are these.

- `@nurodev/workspace/cloudflare` has `compatibilityDate`, the one date that every Worker and Workers test project runs on.
- `@nurodev/workspace/forge` is the `forge` CLI. `pnpm clean` runs `forge clean`.
- `@nurodev/workspace/oxlint/plugin` is the `nurodev` lint plugin. [`plugin.ts`](../packages/@nurodev/workspace/src/oxlint/plugin.ts) lists its rules.
- `@nurodev/workspace/testing` has `defineRepositoryTests` and `defineWorkerTests`, which check the shape of the repository, and the `dedent` tag.
- `@nurodev/workspace/tsconfig.json` is the base `tsconfig` that every workspace extends.
- `@nurodev/workspace/vite-plus` has the `task`, `pack`, and `test` helpers, and the `coverage`, `oxfmt`, and `oxlint` presets.

The root `vite.config.ts` applies the format and lint presets to the whole repository. No workspace has its own format or lint configuration, and a lint rule reports one that does.

Inside the repository, the `exports` of a package point at TypeScript source, so other workspaces use the package without a build. `publishConfig.exports` points at `dist`, and applies only to the published npm package. `vp pack` writes both maps. Do not edit them by hand.

## TypeScript

[`tsrs`](https://github.com/oxc-project/tsrs) typechecks the code. The same compiler backs the type-aware lint rules, so lint and typecheck agree.

Each workspace has two projects: `tsconfig.json` for `src` and the config files, and `__tests__/tsconfig.json` for tests. `task:typecheck` checks both. The root `tsconfig.json` covers the root `*.config.ts` files.

The [base config](../packages/@nurodev/workspace/tsconfig.base.json) is strict and sets three options that change how you write code.

- `allowImportingTsExtensions` lets an import name the `.ts` file, such as `#/vite-plus/tasks.ts`.
- `erasableSyntaxOnly` forbids syntax that emits code, such as `enum`, because Node runs `.ts` files by stripping types.
- `noUncheckedIndexedAccess` makes an indexed read possibly `undefined`.

The base config also loads `@total-typescript/ts-reset`. `JSON.parse` therefore returns `unknown`, not `any`.

A workspace declares its import aliases in the `imports` field of its `package.json`: `#/*` for `src`, and `#/tests/*` for `__tests__`. No `paths` entry and no Vite alias is needed.

## Workers

A Worker is configured in TypeScript through `cloudflare.config.ts`. The repository has no Wrangler config, and a repository test fails if one appears. The [`cf` CLI](https://developers.cloudflare.com/cf/) deploys a Worker and generates the types of its bindings.

- The config imports its entrypoint as a namespace, `import * as entrypoint from '#/index.ts' with { type: 'cf-worker' }`.
- The config takes `compatibilityDate` from `@nurodev/workspace/cloudflare`.
- A secret is declared with `bindings.secret()`, and `.env.example` lists exactly the secrets, each set to `"000"`. A repository test compares the two.
- A config that owns stored resources branches on `ctx.isPreview`, so a preview deploy never touches production data.

The generated types live in `.cloudflare/types`, which Git ignores. `task:typecheck` of a Worker therefore depends on `task:cf-typegen`.

`@cloudflare/vite-plugin` builds and serves a Worker. A Worker's `vite.config.ts` loads the plugin through `lazyPlugins`, and swaps it for the test plugin when `mode` is `test`. [TESTING.md](./TESTING.md) explains the two ways a Worker is tested.

## Dependencies

Every version lives in a catalog in [`pnpm-workspace.yaml`](../pnpm-workspace.yaml). The catalogs are `astro`, `cloudflare`, `tools`, and `utils`. A workspace references `catalog:<name>` or `workspace:`, never a version. A repository test fails on a version.

The same file turns on supply-chain hardening. pnpm refuses a release that is less than one day old, unless `minimumReleaseAgeExclude` lists the package. pnpm also refuses a dependency build script that `allowBuilds` does not list. An install that fails for one of those reasons shows the policy at work. Change the policy on purpose, in that file.

`patches/` holds pnpm patches, registered under `patchedDependencies`.

## CI and release

[`ci.yml`](../.github/workflows/ci.yml) runs `pnpm check`, `pnpm build`, and `pnpm test:coverage` on every pull request and on every push to `main`. A second job dry-runs a deploy of every Worker in its `worker` matrix.

Three more workflows run.

- [`pullfrog.yml`](../.github/workflows/pullfrog.yml) runs the Pullfrog agent on manual dispatch. Pullfrog generates the file.
- [`semantic-prefix.yml`](../.github/workflows/semantic-prefix.yml) checks the pull request title and each commit subject with [`commit-msg`](../.vite-hooks/commit-msg), the same script that the Git hook runs.
- [`zizmor.yml`](../.github/workflows/zizmor.yml) audits the workflows with [zizmor](https://docs.zizmor.sh/).

The three `@nurodev/*` packages share one version. `pnpm release` runs [bumpp](https://github.com/antfu-collective/bumpp), which bumps every `package.json` that is not `private`, commits, and pushes a `v<version>` tag. The tag triggers [`release.yml`](../.github/workflows/release.yml), which runs `pnpm check`, `pnpm build`, and `pnpm test`, then publishes to npm through trusted publishing.

[Renovate](https://docs.renovatebot.com/) opens dependency update pull requests, configured in [`renovate.json`](../renovate.json). It waits three days after a release, groups the non-major updates, and leaves `vite`, `vitest`, `@vitest/coverage-v8`, and `tsrs` alone, because they move with `vite-plus`.
