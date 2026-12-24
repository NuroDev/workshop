# Development

Steps for common changes. Read [ARCHITECTURE.md](./ARCHITECTURE.md) first if a term here is new.

## Check your work

Run both commands before you finish.

```bash
pnpm check    # typecheck, format check, lint
pnpm test     # build every Worker, then run every test project
```

`pnpm format` and `pnpm lint` fix what they can. A lint warning fails `pnpm check`. CI also runs `pnpm test:coverage`, which fails below 100% coverage.

## Run one thing

```bash
pnpm exec vp test run path/to/file.test.ts    # one test file
pnpm exec vp run @workers/pds#task:build      # one task in one workspace
pnpm exec vp run --dry-run --json <task>      # why a cached task missed
```

## Start from a clean slate

`pnpm clean` deletes every `node_modules`, `dist`, `coverage`, and `*.tsbuildinfo`, and the generated `.cloudflare/output` and `.cloudflare/types`. The Vite+ task cache is inside `node_modules/.vite`, so it goes too. Run `pnpm install` afterwards.

## Add a dependency

1. Add the version to a catalog in [`pnpm-workspace.yaml`](../pnpm-workspace.yaml).
2. Reference it in the workspace `package.json` as `catalog:<name>`.
3. Run `pnpm install`.

If pnpm refuses the release because it is less than one day old, wait, or pick an older version.

## Update Vite+

1. Set `vite-plus` in the `tools` catalog to the new version.
2. Set `vite`, `vitest`, `@vitest/coverage-v8`, and `tsrs` to the versions that the new Vite+ uses. The `dependencies` of `node_modules/vite-plus/package.json` list them.
3. Run `pnpm install`, then `pnpm test`. The repository test `the catalogs` lists each entry that does not match.

## Change the compatibility date

Edit `compatibilityDate` in [`cloudflare.ts`](../packages/@nurodev/workspace/src/cloudflare.ts). Every Worker and every Workers test project reads the date from there.

## Add a package

Copy the shape of [`packages/@nurodev/workers-utils`](../packages/@nurodev/workers-utils).

1. Create `package.json`. Add `@nurodev/workspace` as a `workspace:` dev dependency, and declare the `#/*` and `#/tests/*` aliases under `imports`.
2. Create `tsconfig.json` and `__tests__/tsconfig.json`. Both extend `@nurodev/workspace/tsconfig.json`.
3. Create `vite.config.ts`, with `import * as vp from '@nurodev/workspace/vite-plus'`. Define `task:build` with `vp.task.pack()`, `task:test` with `vp.task.test()`, and `task:typecheck` with `vp.task.typecheck()`. Set `pack` to `vp.pack({ entry })` and `test` to `vp.test()`.
4. Write at least one test in `__tests__`.
5. Run `pnpm install`, then `pnpm build`. `vp pack` writes `exports` and `publishConfig.exports` to the `package.json`.
6. Run `pnpm check` and `pnpm test`.

To publish the package, set `private` to `false`, add a `README.md`, and list `dist` under `files`. [`bump.config.ts`](../bump.config.ts) finds every package that is not `private`, so a release bumps it without further setup. Then add a trusted publisher for the package on npm.

## Add a Worker

Copy the shape of [`workers/syno-registry`](../workers/syno-registry) for a Worker with code of its own, or [`workers/discord-presence`](../workers/discord-presence) for a Worker that only hosts a package.

1. Follow steps 1 to 4 of the package steps under `workers/<name>`, but define `task:build` with `vp.task.build()` and omit `pack`. Add the `task:cf-typegen`, `task:deploy`, `task:deploy:preview`, `task:dev`, and `task:preview` tasks, and make `task:typecheck` depend on `task:cf-typegen`.
2. Configure the Worker in `cloudflare.config.ts`, with `compatibilityDate` from `@nurodev/workspace/cloudflare`. Do not add a Wrangler config.
3. Create `.env.example`. List each secret, set to the placeholder `"000"`.
4. Set up the tests as [TESTING.md](./TESTING.md#three-ways-a-test-runs) describes.
5. Add `build:<name>`, `deploy:<name>`, and `preview:<name>` scripts to the root `package.json`.
6. Add `<name>` to the `worker` matrix in [`ci.yml`](../.github/workflows/ci.yml).
7. Write a README that covers setup, secrets, and operations.

## Deploy a Worker

```bash
pnpm preview:<name>    # upload a Cloudflare preview
pnpm deploy:<name>     # deploy to production
```

Both build and typecheck the Worker first. The Worker's README lists the secrets to set before the first deploy.

## Add a lint rule

Prefer a built-in Oxlint rule. Run `pnpm exec vp lint --rules` to list them, then enable the rule in [`oxlint.ts`](../packages/@nurodev/workspace/src/vite-plus/oxlint.ts), under the name of its plugin, such as `unicorn/no-lonely-if`.

When no built-in rule fits, write a custom rule in `@nurodev/workspace`.

1. Create `src/oxlint/rules/<group>/<rule-name>.ts`. Export the rule from `defineRule`. Omit the group for a rule that fits none.
2. Register the rule in [`plugin.ts`](../packages/@nurodev/workspace/src/oxlint/plugin.ts) as `<group>/<rule-name>`.
3. Enable `nurodev/<group>/<rule-name>` in `oxlint.ts`.
4. Create `__tests__/oxlint/rules/<group>/<rule-name>.test.ts`. Use `ruleTester` from `#/tests/oxlint/rule-tester.ts`, and give valid and invalid cases.
5. Run `pnpm check`. Fix each violation that the rule finds in the repository in the same change.

## Add a repository test

Add a case to the matching file in [`testing/`](../packages/@nurodev/workspace/src/testing): `manifests.ts` for a `package.json`, `catalogs.ts` for the catalogs, `workspaces.ts` for a workspace folder, or `workers.ts` for a Worker folder. Test the case itself in `__tests__/testing/`. [`repository.test.ts`](../packages/@nurodev/workspace/__tests__/repository.test.ts) runs every case against this repository.

## Release the published packages

Run `pnpm release`. [bumpp](https://github.com/antfu-collective/bumpp) prompts for the version, commits, tags, and pushes. The tag publishes every package that is not `private`, all at the same version.
