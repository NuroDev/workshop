# Development

Recipes for common changes. Read [architecture.md](./architecture.md) first if a term here is new.

## Check your work

Run both commands before you finish. CI runs the same two.

```bash
pnpm check         # typecheck, format check, lint
pnpm test          # every test project
pnpm test:coverage # every covered workspace, held to the coverage thresholds
```

`pnpm format` and `pnpm lint` fix what they can. A lint warning fails `pnpm check`.

## Start from a clean slate

`pnpm clean` deletes every `node_modules`, `dist`, `coverage`, `*.tsbuildinfo`, and generated `.cloudflare` output, including the Vite+ task cache inside `node_modules/.vite`. It keeps `.env` files and local Worker data in `.cloudflare/state`. Run `pnpm install` afterwards.

## Run one thing

```bash
pnpm exec vp test run path/to/file.test.ts    # one test file
pnpm exec vp test run -t 'name pattern'       # tests by name
pnpm exec vp run @workers/pds#task:build      # one task in one workspace
```

## Add a dependency

1. Add the version to a catalog in [`pnpm-workspace.yaml`](../pnpm-workspace.yaml).
2. Reference it in the workspace `package.json` as `catalog:<name>`.
3. Run `pnpm install`.

## Add a package

Copy the shape of [`packages/@nurodev/workspace`](../packages/@nurodev/workspace).

1. Create `packages/<name>/package.json`. Add `@nurodev/workspace` as a `workspace:` dev dependency, and declare the `#/*` and `#/tests/*` aliases under `imports`.
2. Create `tsconfig.json` and `__tests__/tsconfig.json`. Both extend `@nurodev/workspace/tsconfig.json`.
3. Create `vite.config.ts`, with `import * as vp from '@nurodev/workspace/vite-plus'`. Define `task:build` with `vp.task.pack()`, `task:test` with `vp.task.test()`, and `task:typecheck` with `vp.task.typecheck()`, which checks both `tsconfig` files. Set `pack` to `vp.pack({ entry })` and `test` to `vp.test()`.
4. Run `pnpm install`, then `pnpm check` and `pnpm test`.

The root [`vite.config.ts`](../vite.config.ts) makes every workspace that has a `__tests__` folder a test project, so `pnpm test` runs the new package without further setup.

## Add a Worker

Copy the shape of [`workers/pds`](../workers/pds).

1. Follow the package steps under `workers/<name>`, but define `task:build` with `vp.task.build()`. Add the `task:cf-typegen`, `task:deploy`, `task:deploy:preview`, `task:dev`, and `task:preview` tasks, and make `task:typecheck` depend on `task:cf-typegen`.
2. Configure the Worker in `cloudflare.config.ts`, with `compatibilityDate` from `@nurodev/workspace/cloudflare`. Do not add a Wrangler config.
3. List each secret in `.env.example`, set to the placeholder `"000"`.
4. If the Worker only hosts a package, test the built Worker with `@cloudflare/test-server`, as [`pds.test.ts`](../workers/pds/__tests__/pds.test.ts) does, and make `task:test` depend on `task:build`. If the Worker has code of its own, test its source with `@cloudflare/vitest-plugin`, as [`workers/syno-registry`](../workers/syno-registry) does.
5. Add `build:<name>`, `deploy:<name>`, and `preview:<name>` scripts to the root `package.json`.
6. Add `<name>` to the `worker` matrix in [`ci.yml`](../.github/workflows/ci.yml).
7. Write a README that covers setup, secrets, and operations.

## Add a lint rule

Prefer a built-in Oxlint rule. Run `pnpm exec vp lint --rules` to list them, then enable the rule in [`oxlint.ts`](../packages/@nurodev/workspace/src/vite-plus/oxlint.ts).

When no built-in rule fits, write a custom rule.

1. Create `src/oxlint/rules/<rule-name>.ts` in `@nurodev/workspace`. Export the rule from `defineRule`.
2. Register the rule in [`plugin.ts`](../packages/@nurodev/workspace/src/oxlint/plugin.ts).
3. Enable `nurodev/<rule-name>` in `oxlint.ts`.
4. Create `__tests__/oxlint/rules/<rule-name>.test.ts`. Use `RuleTester` from `vite-plus/lint/plugins-dev`, and give valid and invalid cases.
5. Run `pnpm check`. Fix each violation that the rule finds in the repository in the same change.

## Release the published packages

Run `pnpm release`. [bumpp](https://github.com/antfu-collective/bumpp) prompts for the version, commits, tags, and pushes. The tag publishes every package that is not `private`, all at the same version.

To publish a new package, set `private` to `false`. [`bump.config.ts`](../bump.config.ts) finds every package that is not `private`, so a release bumps it without further setup. Then add a trusted publisher for it on npm.
