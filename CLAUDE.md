# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A pnpm + [Vite+](https://viteplus.dev/) (`vp`) monorepo for Cloudflare Workers and shared TypeScript packages. Workspaces live in `packages/*`, `packages/@nurodev/*`, and `workers/*`.

The `phoenix` branch is a ground-up reset of the codebase (`refactor: reset codebase`). Only two workspaces exist right now: `@nurodev/workspace` (shared config) and `@workers/pds`. The root `README.md` and `.github/workflows/ci.yml` still describe the pre-reset repo: they reference workspaces (`site`, `valor`, `cf-careers-forwarder`, `syno-registry`, `@vlr-gg/*`, ...) and files (`ARCHITECTURE.md`, `TOOLCHAIN.md`, `.node-version`) that no longer exist. Trust the filesystem over those documents.

## Commands

Run from the repo root. Requires the Node.js version in `engines` and the pnpm version in `packageManager` (root `package.json`).

| Command                                | What it does                                                     |
| -------------------------------------- | ---------------------------------------------------------------- |
| `pnpm build`                           | Build every workspace in dependency order (cached)               |
| `pnpm build:pds`                       | Build only the PDS Worker and its dependencies                   |
| `pnpm cf-typegen`                      | Regenerate Worker binding types (`cf workers types`)             |
| `pnpm check`                           | Typecheck every workspace, then `vp check` (format check + lint) |
| `pnpm deploy:pds` / `pnpm preview:pds` | Deploy the PDS Worker, or upload it as a Cloudflare preview      |
| `pnpm dev`                             | Build shared packages, then run every `task:dev` in parallel     |
| `pnpm format`                          | Auto-format with Oxfmt (`vp fmt`)                                |
| `pnpm lint`                            | Lint with auto-fix (`vp lint --fix`)                             |
| `pnpm test`                            | Run all test projects once (`vp test run`)                       |
| `pnpm typecheck`                       | `tsc --noEmit` in every workspace                                |

Single test file, or tests by name:

```bash
pnpm exec vp test run packages/@nurodev/workspace/__tests__/vite-plus.test.ts
pnpm exec vp test run -t 'name pattern'
```

Run one task in one workspace with `pnpm exec vp run <package-name>#<task>`, for example `pnpm exec vp run @workers/pds#task:typecheck`.

`@nurodev/workspace` needs no build inside the repo. Its `exports` point at `src/*.ts`, so the root `vite.config.ts`, every workspace `vite.config.ts`, and every `tsconfig.json` read its source directly. `dist/` is only what gets published.

## Architecture

### Task system

`package.json` scripts are thin wrappers. The real definitions are Vite+ tasks under `run.tasks` in each workspace's `vite.config.ts`, built with the `task.*` helpers from `@nurodev/workspace/vite-plus` (`task.build()`, `task.pack()`, `task.test({ watch: true })`, ...). The helpers own the commands, cache settings, and default `dependsOn`. Change a default in `packages/@nurodev/workspace/src/vite-plus/tasks.ts`, not per workspace. `dependsOn` passed to a helper is appended to its defaults.

- `task:*` (`task:build`, `task:dev`, `task:typecheck`, `task:test`, ...) are per-workspace tasks. Root scripts fan out to them with `vp run -r` or `--filter`.
- `repo:*` (`repo:check`, `repo:format`, `repo:lint`, `repo:test`) are defined only in the root `vite.config.ts` and operate on the whole repo.
- Build, dev, and typecheck tasks declare `dependsOn: [{ from: ['dependencies', 'devDependencies'], task: 'task:build' }]`, so workspace dependencies are built first. Build and typecheck are cached. Dev, deploy, test, and typegen set `cache: false`.

A new workspace needs the same `task:*` names in its own `vite.config.ts` to take part in the root commands. The helpers hardcode those names (`task:build`, `task:typecheck`) in their `dependsOn`. Tests are aggregated through `test.projects` in the root `vite.config.ts`, so a new workspace with tests must be added to that list.

### `@nurodev/workspace` (`packages/@nurodev/workspace`)

The single source of shared tooling config, built with `vp pack` (tsdown) to `dist/`:

- `@nurodev/workspace/vite-plus` exports the `task` helpers (see Task system) and the `oxfmt` and `oxlint` config objects. The root `vite.config.ts` is the only place they are applied (`fmt` and `lint` keys). The lint config extends `@cloudflare/oxlint-config`. Change formatting or lint rules in `src/vite-plus/oxfmt.ts` and `src/vite-plus/oxlint.ts`, not in the root config.
- `@nurodev/workspace/tsconfig.json` maps to `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`, `moduleResolution: bundler`, `ts-reset` types). Every workspace `tsconfig.json` extends it.
- The `exports` and `publishConfig.exports` maps in its `package.json` are generated by `vp pack` (`pack.exports` in its `vite.config.ts`, including the custom `./tsconfig.json` entry). `devExports` makes `exports` point at source and `publishConfig.exports` at `dist/`. Don't edit either by hand.
- Its own `vite.config.ts` imports the helpers through its own `#/*` alias (`#/vite-plus/index.ts`).

### Workers

Workers are configured in TypeScript through `cloudflare.config.ts` (`defineConfig` from `cf/config`), not `wrangler.jsonc`. Bindings, secrets, domains, Durable Object exports, and preview-specific values (`ctx.isPreview`) are all declared there. Bundling uses `@cloudflare/vite-plugin`. Deployment and type generation use the `cf` CLI. Generated binding types land in `.cloudflare/types` (gitignored) and are included by the Worker's `tsconfig.json`, which is why `task:typecheck` depends on `task:cf-typegen`.

Local secrets go in the Worker's own `.env` (both gitignored). `.env.example` lists the names.

`workers/pds` is a single-user AT Protocol PDS that is a one-line re-export of `@getcirrus/pds`. Read `workers/pds/AGENTS.md` before touching it. It has hard constraints, such as never changing `DATA_LOCATION` and keeping the `pino` Vite alias. Operator runbooks are in `workers/pds/guides/`.

### Dependencies

Versions are centralised in `pnpm-workspace.yaml` catalogs (`astro`, `cloudflare`, `tools`, `utils`). Reference them as `catalog:<name>` in a workspace `package.json` instead of pinning a version there. `vite` is aliased to `@voidzero-dev/vite-plus-core`, and `vitest` and `@vitest/*` must match the version bundled with Vite+.

The workspace has supply-chain hardening turned on: a one-day `minimumReleaseAge` (with an exclude list), `strictDepBuilds` with an explicit `allowBuilds` list, and `blockExoticSubdeps`. An install that fails on a brand-new release or a dependency build script is this policy working, so adjust `pnpm-workspace.yaml` deliberately instead of bypassing it.

## Conventions

- Tests live in `__tests__/*.test.ts` in each workspace, with their own `__tests__/tsconfig.json`.
- Formatting is tabs (width 4), single quotes, semicolons, trailing commas, print width 90, sorted imports. `pnpm format` is the source of truth.
- TODOs use the `TODO(@github-username):` template format.
