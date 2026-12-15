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

When a repository test fails, its name and message say which convention you broke. Fix the code, not the test.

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
3. Create `vite.config.ts`. Define `task:build` with `task.pack()`, `task:test` with `task.test()`, and `task:typecheck` with `task.typecheck()` for both `tsconfig` files.
4. Add the directory to `test.projects` in the root [`vite.config.ts`](../vite.config.ts).
5. Run `pnpm install`, then `pnpm check` and `pnpm test`.

## Add a Worker

Copy the shape of [`workers/pds`](../workers/pds).

1. Follow the package steps under `workers/<name>`, but define `task:build` with `task.build()`. Add the `task:cf-typegen`, `task:deploy`, `task:deploy:preview`, `task:dev`, and `task:preview` tasks, and make `task:typecheck` depend on `task:cf-typegen`.
2. Configure the Worker in `cloudflare.config.ts`. Do not add a Wrangler config.
3. List the name of each secret in `.env.example`, without a value.
4. Add `build:<name>`, `deploy:<name>`, and `preview:<name>` scripts to the root `package.json`.
5. Add `<name>` to the `worker` matrix in [`ci.yml`](../.github/workflows/ci.yml). The lint rule `nurodev/cloudflare/require-worker-wiring` checks steps 4 and 5.
6. Write a README that covers setup, secrets, and operations.

## Add a lint rule

Prefer a built-in Oxlint rule. Run `pnpm exec vp lint --rules` to list them, then enable the rule in [`oxlint.ts`](../packages/@nurodev/workspace/src/vite-plus/oxlint.ts).

When no built-in rule fits, write a custom rule.

1. Create `src/oxlint/rules/<rule-name>.ts` in `@nurodev/workspace`. Export the rule from `defineRule`. When the rule belongs to a group, such as `cloudflare` or `result`, put the file in the folder of that group. The group is then part of `<rule-name>`, as in `cloudflare/require-pinned-binding`.
2. Register the rule in [`plugin.ts`](../packages/@nurodev/workspace/src/oxlint/plugin.ts).
3. Enable `nurodev/<rule-name>` in `oxlint.ts`.
4. Create `__tests__/oxlint/rules/<rule-name>.test.ts`. Use the shared `ruleTester`, and give valid and invalid cases. The lint rule `nurodev/oxlint/require-registered-rule` checks steps 2 to 4.
5. Run `pnpm check`. Fix each violation that the rule finds in the repository in the same change.

## Release the published packages

Run `pnpm release`. [bumpp](https://github.com/antfu-collective/bumpp) prompts for the version, commits, tags, and pushes. The tag publishes every package that is not `private`, all at the same version.

To publish a new package, set `private` to `false` and add its `package.json` to `files` in [`bump.config.ts`](../bump.config.ts), which the lint rule `nurodev/require-release-files` checks. Then add a trusted publisher for it on npm.
