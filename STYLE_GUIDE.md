# Style Guide

Coding conventions for the workshop monorepo. Global agent instructions apply by default; this file documents the workshop-specific overrides and emphasis.

## Formatting (oxfmt)

Configured in the root `vite.config.ts` under `fmt`, run through Vite+.

- **Indentation**: tabs, width 4
- **Quotes**: single (`'`); JSX also single
- **Semicolons**: always
- **Trailing commas**: always
- **Arrow parens**: always
- **Bracket spacing**: `{ foo }`
- **Bracket same line**: true (JSX closing `>` on same line)
- **Print width**: 90
- **Single attribute per line**: true (JSX)
- **Sort imports**: `builtin → external → [internal, subpath] → [parent, sibling, index] → unknown`, with newlines between groups, alphabetical
- **Sort `package.json`**: yes
- **Sort Tailwind classes** in `clsx`, `cn`, `cva`, `tw`

## Linting (oxlint)

Configured in the root `vite.config.ts` under `lint`, run through Vite+.

Notable rules:

- **`unicorn/filename-case`**: kebab-case
- **`func-style`**: prefer `function` declarations, arrow functions allowed
- **`consistent-type-definitions`**: use `interface` over `type` aliases for object shapes
- **`array-type`**: generic form (`Array<T>` over `T[]`)
- **`arrow-body-style`**: `as-needed`, but require `return` for object literals
- **`no-param-reassign`**: error
- **`no-shadow`**: error
- **`prefer-template`**: warn
- **`workflows/deterministic-replay`** (`rules/workflows.mjs`): in a function with a `step` parameter, `Date.now()`, `new Date()`, `Math.random()`, `crypto.randomUUID()`, `performance.now()`, and `fetch()` must run inside a `step.do` callback, because Workflows replay everything else

Run `pnpm check` to verify; `pnpm format` and `pnpm lint` to auto-fix.

## Naming

- **Variables / functions**: camelCase, verb-first for functions (`getUserById`)
- **Classes / Types / Interfaces / Zod schemas**: PascalCase
- **Constants**: UPPER_SNAKE_CASE
- **Files / directories**: kebab-case (PascalCase only for component files when the framework demands it)
- **API endpoints**: kebab-case, RESTful
- **Database tables**: snake_case, plural

## TypeScript

- `strict` mode is on, plus `noUncheckedIndexedAccess` and `isolatedModules` (root `tsconfig.json`)
- **Module resolution**: `bundler`
- **No `any`**: prefer `unknown` and narrow
- **Local imports**: The `#/*` alias covers a workspace's whole `src/` tree through its `package.json` `imports` field, and `#/tests/*` covers `__tests__/`; every specifier carries its extension, such as `#/utils/log.ts`, `#/components/Card.tsx`, `#/styles/global.css`, or `#/tests/mocks/server.ts`. Relative imports remain only for paths outside both trees
- **`@total-typescript/ts-reset`** is loaded via `types`: be aware of its overrides (e.g. stricter `Array.includes`, no `any` from `JSON.parse`)

## Preferred libraries

Pinned in the root `package.json` catalog so versions stay aligned across workspaces:

| Need                       | Library                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------- |
| Coverage                   | `@vitest/coverage-v8`                                                                  |
| HTTP framework             | `hono` (`@hono/zod-openapi` for OpenAPI, `@hono/zod-validator` for request validation) |
| HTTP mocking               | `msw`                                                                                  |
| Library build              | Vite+ Pack                                                                             |
| ORM                        | `drizzle-orm` + `drizzle-kit`                                                          |
| Result/error handling      | `better-result`                                                                        |
| Schema validation          | `zod`                                                                                  |
| Styling (where applicable) | `tailwindcss` + `@tailwindcss/vite`                                                    |
| Tests                      | `vitest` + `@cloudflare/vitest-pool-workers` for Workers                               |
| Version bumping            | `bumpp`                                                                                |
| Workers build/deploy       | `cf`.                                                                                  |
| Workers runtime types      | `@cloudflare/workers-types`                                                            |

When you need a new shared dep, add it to the catalog rather than pinning a per-workspace version.

## Patterns

- **Hono routers**: chain handlers (`app.get(...).get(...)`) so the inferred client types stay correct
- **Async functions**: prefer returning a `Result` from `better-result` over throwing
- **Early returns**: prefer over nested conditionals
- **Const over let**: always
- **Imports**: use directory package aliases inside a workspace and package names across workspaces
- **Sorted keys**: object keys alphabetical where practical (lint rule `sort-keys: warn`); `package.json` uses its preferred ordering

## Comments & docs

- **Inline comments**: only for non-obvious _why_
- **JSDoc**: only for public-facing APIs of published packages
- **TODOs**: `TODO(@username)` format

## Don'ts

- No `any`, no `console.log` in production paths, no callback nesting beyond two levels
- No `rm -rf`: use `trash`
- Don't bypass `--no-verify` on git hooks
- Don't add a dependency without a clear reason; prefer the catalog
