# Guardrails

This repository enforces a convention with a check, not with a paragraph. A check fails in front of the person or agent who broke the convention, at the moment they broke it. A paragraph depends on someone reading it first.

`pnpm check` and `pnpm test` run every check below. The commit message check also runs in a Git hook and in CI, where the real messages are.

## Where each check lives

| Kind of convention                                             | Mechanism                               | Source of truth                                                           |
| -------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------- |
| Layout of code: quotes, tabs, import order                     | Formatter                               | [`oxfmt.ts`](../packages/@nurodev/workspace/src/vite-plus/oxfmt.ts)       |
| Shape of code inside one file                                  | Lint rule, built-in or from a preset    | [`oxlint.ts`](../packages/@nurodev/workspace/src/vite-plus/oxlint.ts)     |
| Shape of code that no built-in rule covers                     | Custom lint rule                        | [`src/oxlint/rules`](../packages/@nurodev/workspace/src/oxlint/rules)     |
| Types                                                          | `tsrs`, strict mode                     | [`tsconfig.base.json`](../packages/@nurodev/workspace/tsconfig.base.json) |
| Structure of the repository: files, manifests, workflows, docs | Repository test                         | [`repo.test.ts`](../packages/@nurodev/workspace/__tests__/repo.test.ts)   |
| Subject of a commit message or a pull request title            | Git hook and CI job                     | [`commit-msg`](../.vite-hooks/commit-msg)                                 |
| Test coverage of a workspace                                   | Vitest threshold                        | [`coverage.ts`](../packages/@nurodev/workspace/src/vite-plus/coverage.ts) |
| An invariant of one workspace                                  | Lint rule with options, set at the root | [`vite.config.ts`](../vite.config.ts)                                     |

Each file in the right column is the complete list for its row. This page does not repeat the lists, because a copy goes stale.

The lint preset extends [`@cloudflare/oxlint-config`](https://github.com/cloudflare/oxlint-config). Run `pnpm exec vp lint --print-config` to see every active rule.

## Add a guardrail when a mistake repeats

When you correct the same mistake a second time, encode the correction. Pick the first mechanism in this list that can express it.

1. A type that makes the mistake fail to compile.
2. A built-in lint rule.
3. A custom lint rule, when the mistake is visible in the syntax of one file. A rule may also read the files that the linted file imports or configures.
4. A repository test, when the mistake is about which files exist or what a config file contains.

[development.md](./development.md#add-a-lint-rule) has the steps for a lint rule. Land the guardrail together with the fixes for what it finds, so the check starts green.

Do not add a sentence to `CLAUDE.md` for something a check can catch.

## Rules for the rules

- A warning fails the check. `warn` and `error` differ only in the editor.
- A disable comment must name the rule that it disables, and say why after `--`. Oxlint reports a disable comment that no longer suppresses anything.
- Turn a rule off in `oxlint.ts` with a comment that says why. Do not turn a rule off in a workspace.

## What no check enforces yet

These conventions still depend on the author. Each is a candidate for a guardrail when code that needs it arrives.

- A function that returns a promise without awaiting it returns a `Result`. Checks already forbid `throw` and `try`/`catch`, allow a schema `parse` and a `fetch` only inside a `Result.try` callback, and allow an `await` only when the files show that the promise cannot reject. A class that extends a class of a package is exempt, because the package calls its methods, and the runtime owns what a rejection in a Durable Object does. A getter is exempt too, because it returns before a promise settles.
- A schema is the source of truth, and types derive from it. Checks already require a `Schema` suffix on the name of a schema, cover a type that shares a file with the schema named after it or imports that schema, forbid an object type written by hand in a `schemas` folder, and allow source code to build a schema only in that folder.
