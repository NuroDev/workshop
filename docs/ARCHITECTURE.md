# Architecture

The ideas behind this repository that no single file states. The code is the source of truth for everything else: each workspace has a README, and each config file is short. For how code is written and checked, read [CONVENTIONS.md](./CONVENTIONS.md).

## Scripts run tasks, and helpers own the commands

A `package.json` script never runs a tool directly. Each script runs a [Vite+](https://viteplus.dev/) task, defined under `run.tasks` in a `vite.config.ts`. A `task:*` task belongs to one workspace. A `workspace:*` task belongs to the root and acts on the whole repository, mostly by running the same `task:*` name in every workspace.

A config does not write a task by hand. It calls a helper from [`@nurodev/workspace/vite-plus`](../packages/@nurodev/workspace/src/vite-plus), and the helper owns the command, the cache setting, and the dependency order. To change how every workspace builds, tests, or typechecks, change the helper.

`@nurodev/workspace` is also the single source of the format preset, the lint preset, the base `tsconfig`, and the repository tests. No workspace configures those tools itself.

## Packages export source

Inside the repository, the `exports` of a package point at TypeScript source, so another workspace uses the package without a build. `publishConfig.exports` points at `dist` and applies only to the published npm package. `vp pack` writes both maps. Do not edit them by hand.

## One toolchain, and its pins move together

Vite+ bundles the formatter, the linter, the test runner, the library bundler, and the task runner. Import the Vite+ entry, such as `vite-plus/test`, never the bundled tool.

The catalog pins the tools that Vite+ bundles to exact versions, because each must match the version inside Vite+. The typechecker is one of them, so the type-aware lint rules and the typecheck run the same compiler. Update the pins together with `vite-plus`. A repository test fails on a mismatch.

## Workers are configured in TypeScript

A Worker is configured through `cloudflare.config.ts` and deployed with the [`cf` CLI](https://developers.cloudflare.com/cf/). The repository has no Wrangler config.

- Binding types are generated into `.cloudflare/types`, which Git ignores. The typecheck of a Worker therefore runs the type generation first.
- Every Worker and every Workers test project takes one compatibility date from `@nurodev/workspace/cloudflare`, so the runtimes cannot diverge.
- A preview deploy runs the same config with `ctx.isPreview` set. A config that binds stored data picks a separate resource for a preview, so a preview never reads or writes production data.

A Worker is tested in one of two ways. A Worker with code of its own runs its tests inside the Workers runtime, through `@cloudflare/vitest-plugin`. A Worker that only re-exports a package has no source to import, so its tests start the built Worker with `@cloudflare/test-server` and send it requests.

The gateway in [`workers/site`](../workers/site) is the exception. It has code of its own, but all its tests run in Node.js, because a test project uses one runtime and `@cloudflare/test-server` needs Node.js to start the built Workers.

## The website is a gateway in front of its designs

The website can serve several designs at once, and a visitor picks one. Each design is a Worker of its own, so it has its own dependencies, build, and deploy, and a change to one design cannot break another. A domain belongs to one Worker, so the gateway, [`workers/site`](../workers/site), holds it and forwards each request to a design over a service binding. The content is in [`@nurodev/astro`](../packages/@nurodev/astro), which every design reads.

A cookie picks the design of a page, but the path picks the design of an asset. A visitor can switch designs in one tab while a page of the old design is open in another. That page still asks for the images and scripts of the old design, and the cookie would send those requests to the new one. The path also lets a cache keep an asset without regard to the cookie.

The gateway has no dev server. `pnpm preview` in the gateway serves built Workers. The Cloudflare Vite plugin can run other Workers beside the gateway as auxiliary Workers, but it serves no assets for them, and a design is mostly assets.

## Versions live in catalogs

A workspace never names a version. It references a catalog in [`pnpm-workspace.yaml`](../pnpm-workspace.yaml), or `workspace:*`.

The same file turns on supply-chain hardening: pnpm refuses a release that is too new, and refuses a dependency build script that is not allowed by name. An install that fails for one of those reasons shows the policy at work. Change the policy on purpose, in that file.

## Change files drive releases

Each published package has its own version. A change that a user of a package can notice comes with a [changeset](https://changesets.dev), a Markdown file in `.changeset/` that names the packages, the size of the bump, and the changelog entry. A package that depends on a bumped package gets a patch bump, because npm receives an exact version for each `workspace:*` dependency. Workers are private, so changesets never versions or publishes them.

[`release.yml`](../.github/workflows/release.yml) runs on every push to `main`. While changesets are pending, it keeps a release pull request open. When none are left and a version is not on npm, it stages that version through trusted publishing, then creates its tag and GitHub release. A maintainer approves staged versions with 2FA. CI cannot make a version public on its own, so a tag or a GitHub release does not mean that its version is live.
