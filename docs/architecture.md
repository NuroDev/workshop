# Architecture

How the repository fits together, and why. For task recipes, read [development.md](./development.md). For what the checks enforce, read [guardrails.md](./guardrails.md).

## Workspaces

`pnpm-workspace.yaml` defines three workspace globs.

- `packages/*` and `packages/@nurodev/*` hold shared TypeScript packages.
- `workers/*` holds Cloudflare Workers, one directory per Worker.

[`@nurodev/workspace`](../packages/@nurodev/workspace) is the shared tooling package. [`@nurodev/durable-discord-presence`](../packages/@nurodev/durable-discord-presence) is a Durable Object that serves Discord presence, with a Worker and a browser client for it. [`@nurodev/workers-utils`](../packages/@nurodev/workers-utils) is a library of utilities for Workers. [`@workers/cf-careers-forwarder`](../workers/cf-careers-forwarder) is a Workflow that posts new Cloudflare Trust & Safety roles in London to Discord. [`@workers/discord-presence`](../workers/discord-presence) hosts that Durable Object in a Worker of its own. [`@workers/pds`](../workers/pds) is an AT Protocol Personal Data Server. [`@workers/syno-registry`](../workers/syno-registry) is a package source for Synology Package Center.

## One toolchain: Vite+

[Vite+](https://viteplus.dev/) (`vp`) bundles the formatter (Oxfmt), the linter (Oxlint), the test runner (Vitest), the library bundler (tsdown), and a task runner. Run `pnpm exec vp --version` to see the bundled versions.

Import the Vite+ entry, never the bundled tool. Tests import `vite-plus/test`, not `vitest`. The lint rule `vite-plus/prefer-vite-plus-imports` reports the wrong import.

The catalog pins `vite-plus`, `vitest`, `@vitest/coverage-v8`, and `tsrs` to exact versions, because each must match the version that Vite+ bundles. Bump them together. The repository test fails on a mismatch.

## Tasks

A `package.json` script never runs a tool directly. Each script runs a Vite+ task, and the task is defined under `run.tasks` in a `vite.config.ts`.

- `task:*` tasks belong to one workspace.
- `workspace:*` tasks belong to the root [`vite.config.ts`](../vite.config.ts) and act on the whole repository. Every root script that acts on the whole repository runs one, such as `pnpm build` and `workspace:build`. Some run the same `task:*` name in every workspace, so a workspace takes part by defining that name.

A `vite.config.ts` imports the shared tooling as a namespace, `import * as vp from '@nurodev/workspace/vite-plus'`. A workspace builds its task definitions with the `vp.task.*` helpers in [`tasks.ts`](../packages/@nurodev/workspace/src/vite-plus/tasks.ts). The root builds its own with the `vp.task.workspace.*` helpers in [`workspace-tasks.ts`](../packages/@nurodev/workspace/src/vite-plus/workspace-tasks.ts). A helper owns the command, the cache setting, and the dependency order. To change how every workspace builds or typechecks, change the helper.

The build helpers, `vp.task.build()` and `vp.task.pack()`, depend on `task:build` of the workspace's own workspace dependencies, so Vite+ builds a shared package before the workspace that imports it. Typechecking, dev servers, and previews do not, because workspace packages export TypeScript source inside the repository. Vite+ caches `task:build`, `task:cf-typegen`, `task:typecheck`, and single test runs, and replays the cached output when the inputs did not change. Watched tests, dev servers, and deploys always run.

## The shared tooling package

`@nurodev/workspace` is the single source of tooling configuration.

| Export                             | Contents                                                        |
| ---------------------------------- | --------------------------------------------------------------- |
| `@nurodev/workspace/vite-plus`     | The `task` helpers, the `oxfmt` preset, and the `oxlint` preset |
| `@nurodev/workspace/cloudflare`    | `compatibilityDate`, the one date that every Worker runs on     |
| `@nurodev/workspace/oxlint/plugin` | The `nurodev` lint plugin, which has no rules yet               |
| `@nurodev/workspace/tsconfig.json` | The base `tsconfig` that every workspace extends                |

The root `vite.config.ts` applies the two presets to the whole repository. No workspace has its own format or lint configuration.

Inside the repository, the package `exports` point at TypeScript source, so other workspaces use the package without a build. `publishConfig.exports` points at `dist`, and applies only to the published npm package. `vp pack` generates both maps, so do not edit them by hand.

## TypeScript

[`tsrs`](https://github.com/oxc-project/tsrs) typechecks the code. The same compiler backs the type-aware lint rules, so lint and typecheck agree.

Each workspace has two projects: `tsconfig.json` for `src` and the config files, and `__tests__/tsconfig.json` for tests. `task:typecheck` checks both.

The base config loads `@total-typescript/ts-reset`. `JSON.parse` therefore returns `unknown`, not `any`.

A workspace declares its import alias in the `imports` field of its `package.json`, for example `"#/*": "./src/*"`. An import specifier carries its file extension, such as `#/vite-plus/tasks.ts`. No `paths` entry and no Vite alias is needed.

## Workers

A Worker is configured in TypeScript through `cloudflare.config.ts`. The repository has no Wrangler config. The [`cf` CLI](https://developers.cloudflare.com/cf/) deploys a Worker and generates the types of its bindings.

The generated types live in `.cloudflare/types`, which Git ignores. `task:typecheck` of a Worker therefore depends on `task:cf-typegen`.

`@cloudflare/vite-plugin` builds and serves a Worker. A Worker that only hosts a package tests the built Worker through `@cloudflare/test-server`. A Worker with code of its own, or a package that needs the Workers runtime under test, uses `@cloudflare/vitest-plugin`, which runs its tests inside the runtime.

Each Worker's README documents its own setup, secrets, and operations.

## Dependencies

Every version lives in a catalog in [`pnpm-workspace.yaml`](../pnpm-workspace.yaml). A workspace references `catalog:<name>` or `workspace:`, never a version.

The same file turns on supply-chain hardening. pnpm refuses a release that is less than one day old, and refuses a dependency build script that `allowBuilds` does not list. An install that fails for one of those reasons shows the policy at work. Change the policy on purpose, in that file.

## CI and release

[`ci.yml`](../.github/workflows/ci.yml) runs `pnpm check`, `pnpm build`, and `pnpm test` on every pull request, then dry-runs a deploy of every Worker.

`@nurodev/durable-discord-presence`, `@nurodev/workers-utils`, and `@nurodev/workspace` are the published packages, and they share one version. `pnpm release` bumps all three, commits, and pushes a `v<version>` tag. The tag triggers [`release.yml`](../.github/workflows/release.yml), which publishes all three to npm through trusted publishing.

[Renovate](https://docs.renovatebot.com/) opens dependency update pull requests, configured in [`renovate.json`](../renovate.json). It waits three days after a release, and leaves the versions that must match Vite+ alone.
