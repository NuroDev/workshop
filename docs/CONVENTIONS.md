# Conventions

This repository enforces a convention with a check, not with a paragraph. Write the code, run `vp check --fix`, and follow what the check reports. This page covers only what a check cannot tell you.

## Where each check lives

| Kind of convention                                      | Mechanism                            | Source of truth                                                           |
| ------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------- |
| Layout of code: quotes, tabs, import order              | Formatter                            | [`oxfmt.ts`](../packages/@nurodev/workspace/src/vite-plus/oxfmt.ts)       |
| Shape of code inside one file                           | Lint rule, built-in or from a plugin | [`oxlint.ts`](../packages/@nurodev/workspace/src/vite-plus/oxlint.ts)     |
| Files, exports, and dependencies that nothing uses      | knip                                 | [`knip.config.ts`](../knip.config.ts)                                     |
| Types                                                   | `tsrs`, strict mode                  | [`tsconfig.base.json`](../packages/@nurodev/workspace/tsconfig.base.json) |
| Subject of a commit message or a pull request title     | Git hook and CI job                  | [`commit-msg`](../.vite-hooks/commit-msg)                                 |
| Shape of the repository: files that must exist or agree | Repository test                      | [`testing/`](../packages/@nurodev/workspace/src/testing)                  |
| Test coverage                                           | Vitest threshold                     | [`coverage.ts`](../packages/@nurodev/workspace/src/vite-plus/coverage.ts) |
| Security of GitHub Actions workflows                    | zizmor CI job                        | [`zizmor.yml`](../.github/zizmor.yml)                                     |

Each file in the right column is the complete list for its row. This page does not repeat the lists, because a copy goes stale.

## Two conventions that shape a design

Lint rules enforce both, but learn them before you design a module. A late fix means a rewrite.

- **Errors are values.** A function that can fail returns a `Result` from `better-result`. It does not throw, and its caller does not catch.
- **A schema is the source of truth.** Define the schema first, then derive the type from it. Parse external data with the schema where the data enters.

## What no check enforces

These depend on the author.

- Lint rules forbid `throw`, `try` with a `catch`, and a promise `.catch()`, but no check sees a call that throws or rejects on its own. Wrap such a call so that it returns a `Result`. Leave it unwrapped only when no caller can act on the failure and the platform needs the throw. `DurableKV` does not wrap a storage call, because `transactionSync` rolls back, and an alarm retries, only when the call throws.
- A lint rule requires a type to derive from its schema, but only when both are in one file.
- A test asserts what a caller can observe, such as a response or a returned `Result`, not how the code produced it.
- The README of a Worker covers its setup, secrets, and operations. A lint rule checks only that it names each secret, and a test checks only that the file exists.

## Steps for a new Worker or package

`pnpm test` fails until a new Worker has a `cloudflare.config.ts`, a `README.md`, its root scripts, and its entry in the `worker` matrix of `ci.yml`. No check covers the steps below, because they change settings that Cloudflare and npm keep outside the repository.

### A new Worker

1. Add the Worker to the table in the root [`README.md`](../README.md).
2. If the Worker has secrets, deploy it once from its folder with `--secrets-file`, as its README describes. A Worker that does not exist yet cannot hold secrets.
3. Connect the Worker to Workers Builds.
4. From `main`, run `pnpm set-watch-paths` in the Worker's folder. It sets which paths start a build. Run it again when the workspace dependencies of the Worker change.
5. Run `pnpm subscribe` in `workers/build-notifier`. Until you do, the builds of the Worker are not posted to Discord, and nothing reports the gap.

### A new published package

1. Add a trusted publisher for the package on npm before its first release. Allow it to stage only, not to publish directly.
2. Add the package to the packages that the `NPM_STAGE_TOKEN` of [`release-notifier`](../workers/release-notifier) can read. Until you do, its staged releases are not posted to Discord, and nothing reports the gap.

## Rules for the rules

- A warning fails the check. `warn` and `error` differ only in the editor.
- A disable comment names the rule that it disables, and says why after `--`.
- A disable comment that suppresses nothing fails the check, and `vp check --fix` deletes it.
- Turn a rule off in `oxlint.ts`, with a comment that says why. Do not turn a rule off in a workspace.

## Add a check when a mistake repeats

A check fails in front of the person or agent who broke the convention, at the moment they broke it. A paragraph depends on someone reading it first.

When you correct the same mistake a second time, encode the correction. Pick the first mechanism in this list that can express it.

1. A type that makes the mistake fail to compile.
2. A built-in lint rule.
3. A custom lint rule in the `nurodev` plugin, when no built-in rule fits. It can also read other files, as `cloudflare/require-env-example` reads the `.env.example` beside a config, and `no-restricted-export-imports` follows the imports of a package export.
4. A case in the repository tests, when the convention spans folders or lives in JSON, which a lint rule cannot see.

Land the check together with the fixes for what it finds, so the check starts green. Then delete the sentence that the check replaces, from this page and from `AGENTS.md`.
