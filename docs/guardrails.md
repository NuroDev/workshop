# Guardrails

This repository enforces a convention with a check, not with a paragraph. A check fails in front of the person or agent who broke the convention, at the moment they broke it. A paragraph depends on someone reading it first.

`pnpm check` runs the formatter, the linter, and the typecheck. `pnpm test:coverage` holds the combined coverage of every workspace to the threshold. The commit message check runs in a Git hook and in CI. [zizmor](https://docs.zizmor.sh/) audits the GitHub Actions workflows in CI.

## Where each check lives

| Kind of convention                                      | Mechanism                            | Source of truth                                                           |
| ------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------- |
| Layout of code: quotes, tabs, import order              | Formatter                            | [`oxfmt.ts`](../packages/@nurodev/workspace/src/vite-plus/oxfmt.ts)       |
| Shape of code inside one file                           | Lint rule, built-in or from a preset | [`oxlint.ts`](../packages/@nurodev/workspace/src/vite-plus/oxlint.ts)     |
| Types                                                   | `tsrs`, strict mode                  | [`tsconfig.base.json`](../packages/@nurodev/workspace/tsconfig.base.json) |
| Subject of a commit message or a pull request title     | Git hook and CI job                  | [`commit-msg`](../.vite-hooks/commit-msg)                                 |
| Shape of the repository: files that must exist or agree | Repository test                      | [`testing/`](../packages/@nurodev/workspace/src/testing)                  |
| Test coverage of all workspaces combined                | Vitest threshold                     | [`coverage.ts`](../packages/@nurodev/workspace/src/vite-plus/coverage.ts) |
| Security of GitHub Actions workflows                    | zizmor CI job                        | [`zizmor.yml`](../.github/zizmor.yml)                                     |

Each file in the right column is the complete list for its row. This page does not repeat the lists, because a copy goes stale.

The lint preset extends [`@cloudflare/oxlint-config`](https://github.com/cloudflare/oxlint-config). Run `pnpm exec vp lint --print-config` to see every active rule.

## Add a guardrail when a mistake repeats

When you correct the same mistake a second time, encode the correction. Pick the first mechanism in this list that can express it.

1. A type that makes the mistake fail to compile.
2. A built-in lint rule.
3. A custom lint rule in the `nurodev` plugin, when no built-in rule fits.
4. A case in the repository test, when the convention spans files or lives in JSON, which a lint rule cannot see. The cases live in [`testing/`](../packages/@nurodev/workspace/src/testing), so every repository that calls them gets the new case.

[development.md](./development.md#add-a-lint-rule) has the steps for a lint rule. Land the guardrail together with the fixes for what it finds, so the check starts green.

Do not add a sentence to `AGENTS.md` for something a check can catch.

## Rules for the rules

- A warning fails the check. `warn` and `error` differ only in the editor.
- A disable comment must name the rule that it disables, and say why after `--`. Oxlint reports a disable comment that no longer suppresses anything.
- Turn a rule off in `oxlint.ts`. Do not turn a rule off in a workspace.

## What no check enforces yet

These conventions depend on the author.

- A function that can fail returns a `Result` from `better-result`. Lint rules forbid `throw` and `try` with a `catch`, but no check sees a call that throws or rejects on its own.
- A schema is the source of truth, and types derive from it. A lint rule requires a type to derive from the schema named after it, but only when both are in one file.
