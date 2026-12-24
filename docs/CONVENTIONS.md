# Conventions

How code is written in this repository. A check enforces almost every convention on this page, so this page describes the shape and links to the file that holds the complete list. Read it before you write code, so that the first `vp check --fix` passes.

## Where each check lives

| Kind of convention                                      | Mechanism                            | Source of truth                                                           |
| ------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------- |
| Layout of code: quotes, tabs, import order              | Formatter                            | [`oxfmt.ts`](../packages/@nurodev/workspace/src/vite-plus/oxfmt.ts)       |
| Shape of code inside one file                           | Lint rule, built-in or from a plugin | [`oxlint.ts`](../packages/@nurodev/workspace/src/vite-plus/oxlint.ts)     |
| Types                                                   | `tsrs`, strict mode                  | [`tsconfig.base.json`](../packages/@nurodev/workspace/tsconfig.base.json) |
| Subject of a commit message or a pull request title     | Git hook and CI job                  | [`commit-msg`](../.vite-hooks/commit-msg)                                 |
| Shape of the repository: files that must exist or agree | Repository test                      | [`testing/`](../packages/@nurodev/workspace/src/testing)                  |
| Test coverage                                           | Vitest threshold                     | [`coverage.ts`](../packages/@nurodev/workspace/src/vite-plus/coverage.ts) |
| Security of GitHub Actions workflows                    | zizmor CI job                        | [`zizmor.yml`](../.github/zizmor.yml)                                     |

Each file in the right column is the complete list for its row. This page does not repeat the lists, because a copy goes stale.

The lint preset extends [`@cloudflare/oxlint-config`](https://github.com/cloudflare/oxlint-config), and loads the `nurodev` plugin and some rules of [`@durability/lint`](https://durability.build/lint/). Run `pnpm exec vp lint --print-config` to see every active rule. The source of a `nurodev` rule is in [`src/oxlint/rules`](../packages/@nurodev/workspace/src/oxlint/rules), under the same path as its name.

## Errors are values

A function that can fail returns a `Result` from `better-result`. The `nurodev/result/*` rules enforce the pattern.

- Do not `throw`, and do not write `try` with a `catch`. Wrap a call that can throw in `Result.try` or `Result.tryPromise`.
- Call `safeFetch` from `@nurodev/workers-utils/fetch`, not `fetch`. Call `safeJsonParse` from `@nurodev/workers-utils/json`, not `JSON.parse`.
- Make each error a `TaggedError` class, so a caller can tell failures apart by `_tag`.
- Do not call `unwrap`, because it throws. Handle both outcomes with `match`.

[`seen.ts`](../workers/cf-careers-forwarder/src/lib/seen.ts) is a short example.

## Schemas are the source of truth

The `nurodev/schema/*` rules enforce the pattern.

- Build a zod schema in a `schemas` folder, in a file that ends in `.schema.ts`.
- Name the schema with a `Schema` suffix, such as `SeenIdsSchema`. Derive the type from the schema, as `type SeenIds = z.infer<typeof SeenIdsSchema>`.
- Do not call a `parse` that throws. Use `safeParse`, or pass the schema to `safeFetch` or `safeJsonParse`.
- Keep zod out of a `./client` export, because the client runs in a browser. A repository test follows the imports of the export.

## Files and names

- Name every file in kebab case.
- A file under `schemas` ends in `.schema.ts`. A file under `src/workers` ends in `.worker.ts`, and a file under `src/workflows` ends in `.workflow.ts`. In tests, a file under `fixtures` ends in `.fixture.ts`, and a file under `mocks` ends in `.mock.ts`.
- Name a module-level constant that holds a primitive literal in `UPPER_SNAKE_CASE`.
- Declare an object type with `interface`, without an `I` prefix. Write an array type as `Array<T>`.
- Write a JSDoc comment on every exported function and class.
- Give a `TODO` comment an owner, as `TODO(@github-username):`.
- Do not write an em dash anywhere, in code, strings, or comments.

## Imports

- Import through the `#/` alias, with the `.ts` extension, such as `#/lib/seen.ts`. A relative import fails the lint.
- Import a type with `import type`.
- Import from `vite-plus/*`, not from the tool that Vite+ bundles.
- Do not import `node:path`. Build a path with `new URL()`.
- In a test, take `expect` from the test context, as `it('...', ({ expect }) => {})`. Do not import it.

## Functions and objects

- Declare a named function with `function`, and give it an explicit return type.
- A function takes at most three parameters. Pass an object for more.
- Sort the keys of an object alphabetically, and write one property per line.
- Nest callbacks at most two levels deep, or three in a test.

## Logging

`console` fails the lint. A Worker creates one logger in `src/logger.ts` with `createLogger` from `@nurodev/workers-utils/logger`, and names a child logger for each part of the Worker. [`logger.ts`](../workers/cf-careers-forwarder/src/logger.ts) is an example.

## Hono

- Chain every route onto the app where it is created, so the type of the app carries every route.
- Write each fixed segment of a route path in kebab case.
- Call the app from a test through `testClient` from `hono/testing`.

## Durable Objects and Workflows

The `nurodev/cloudflare/durable-objects/*`, `nurodev/cloudflare/workflows/*`, and `durability/*` rules encode the platform's pitfalls, such as an `await` between two storage writes, or a side effect outside a Workflow step. Read the rule names in [`oxlint.ts`](../packages/@nurodev/workspace/src/vite-plus/oxlint.ts) before you write either one.

## Config files

- A workspace `vite.config.ts` defines its tasks with the `vp.task.*` helpers and its test project with `vp.test()`. It holds no format or lint configuration.
- A Worker's `vite.config.ts` defines at least `task:build`, `task:cf-typegen`, `task:dev`, and `task:typecheck`.
- A `cloudflare.config.ts` takes the shared `compatibilityDate`, declares each secret with `bindings.secret()`, turns on observability, stores Durable Object data in SQLite, and isolates the resources of a preview.

## Commits

A commit subject and a pull request title start with a semantic prefix, such as `feat:` or `fix(pds):`. [`commit-msg`](../.vite-hooks/commit-msg) holds the pattern.

## Rules for the rules

- A warning fails the check. `warn` and `error` differ only in the editor.
- A disable comment must name the rule that it disables, and say why after `--`. Oxlint reports a disable comment that no longer suppresses anything.
- Turn a rule off in `oxlint.ts`, with a comment above it that says why. Do not turn a rule off in a workspace.

## What no check enforces

These conventions depend on the author.

- A function that can fail returns a `Result`. Lint rules forbid `throw` and `try` with a `catch`, but no check sees a call that throws or rejects on its own.
- A type derives from its schema. The lint rule sees the pair only when both are in one file.
- A Worker's README covers its setup, secrets, and operations. A repository test requires a README only for a published package.

## Add a check when a mistake repeats

This repository enforces a convention with a check, not with a paragraph. A check fails in front of the person or agent who broke the convention, at the moment they broke it. A paragraph depends on someone reading it first.

When you correct the same mistake a second time, encode the correction. Pick the first mechanism in this list that can express it.

1. A type that makes the mistake fail to compile.
2. A built-in lint rule.
3. A custom lint rule in the `nurodev` plugin, when no built-in rule fits.
4. A case in the repository tests, when the convention spans files or lives in JSON, which a lint rule cannot see.

[DEVELOPMENT.md](./DEVELOPMENT.md#add-a-lint-rule) has the steps for a lint rule. Land the check together with the fixes for what it finds, so the check starts green.

Do not add a sentence to `AGENTS.md` or to this page for something a check can catch.
