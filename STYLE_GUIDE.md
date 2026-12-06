# Style guide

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
- **Line endings**: LF
- **Single attribute per line**: true (JSX)
- **Sort imports**: on, with Oxfmt's default groups
- **Sort `package.json`**: yes
- **Sort Tailwind classes** in `clsx`, `cn`, `cva`
- **Astro**: `.astro` files are formatted too

## Linting (oxlint)

Configured in the root `vite.config.ts` under `lint`, run through Vite+. It extends `@cloudflare/oxlint-config`, which adds type-aware rules for unsafe `any`, floating promises, exhaustive switches, and type-only imports. Rules that don't fit the repo are turned off or narrowed in `vite.config.ts` with a comment that gives the reason.

Notable rules:

- **`unicorn/filename-case`**: kebab-case
- **`func-style`**: prefer `function` declarations, arrow functions allowed
- **`consistent-type-definitions`**: use `interface` over `type` aliases for object shapes
- **`array-type`**: generic form (`Array<T>` over `T[]`)
- **`arrow-body-style`**: `as-needed`; object literals may use the concise `() => ({ ... })` form
- **`no-param-reassign`**: error
- **`no-shadow`**: error
- **`prefer-template`**: warn
- **`workflows/deterministic-replay`** (`rules/workflows.mjs`): in a `WorkflowEntrypoint` subclass's `run()`, or in a function that takes the step as a parameter typed `WorkflowStep` or named `step`, `Date()`, `Date.now()`, `new Date()`, `Math.random()`, `crypto.randomUUID()`, `crypto.getRandomValues()`, `performance.now()`, and `fetch()` (also through `globalThis`) must run inside a `step.do` callback, because Workflows replay everything else. The rule only checks modules that import `WorkflowEntrypoint` or `WorkflowStep` from `cloudflare:workers`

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
- **Local imports**: The `#/*` alias covers a workspace's whole `src/` tree through its `package.json` `imports` field, and `#/tests/*` covers `__tests__/`. Every specifier carries its extension, such as `#/utils/log.ts`, `#/components/Card.tsx`, `#/styles/global.css`, or `#/tests/mocks/server.ts`. Relative imports remain only for paths outside both trees
- **`@total-typescript/ts-reset`** is loaded via `types`. Expect its overrides, such as stricter `Array.includes` and no `any` from `JSON.parse`

## Preferred libraries

Pinned in the root catalog in `pnpm-workspace.yaml` so versions stay aligned across workspaces:

| Need                       | Library                                                           |
| -------------------------- | ----------------------------------------------------------------- |
| Class names                | `cnfast`                                                          |
| Coverage                   | `@vitest/coverage-v8`                                             |
| HTTP framework             | `hono` (`@hono/zod-validator` for request validation)             |
| HTTP mocking               | `msw` (`@msw/cloudflare` in Worker tests)                         |
| Library build              | Vite+ Pack                                                        |
| Result/error handling      | `better-result`                                                   |
| Schema validation          | `zod`                                                             |
| Styling (where applicable) | `tailwindcss` and `@tailwindcss/vite`                             |
| Tests                      | Vite+ Test (`vitest`) and `@cloudflare/vitest-plugin` for Workers |
| Version bumping            | `bumpp`                                                           |
| Workers build/deploy       | `cf`                                                              |
| Workers runtime types      | `@cloudflare/workers-types`                                       |

When you need a new shared dependency, add it to the catalog rather than pinning a per-workspace version.

## Patterns

- **Hono routers**: chain handlers (`app.get(...).get(...)`) so the inferred client types stay correct
- **Async functions**: prefer returning a `Result` from `better-result` over throwing
- **Early returns**: prefer over nested conditionals
- **Const over let**: always
- **Imports**: use `#/` package imports with file extensions inside a workspace and package names across workspaces
- **Sorted keys**: object keys alphabetical where practical (lint rule `sort-keys: warn`); `package.json` uses its preferred ordering

## Comments and docs

- **Inline comments**: only for non-obvious _why_
- **JSDoc**: on exported functions and classes; the custom `bombshell-dev/require-export-jsdoc` rule in `rules/plugin.mjs` warns when one is missing
- **TODOs**: `TODO(@username)` format

## Don'ts

- No `any`, no `console.log` in production paths, no callback nesting beyond two levels
- Use `trash`, not `rm -rf`
- Don't bypass `--no-verify` on git hooks
- Don't add a dependency without a clear reason; prefer the catalog
