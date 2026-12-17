# Toolchain

The tools that build, check, test, and deploy the workshop monorepo.

## Package manager: pnpm

- **Version**: pinned by `packageManager` in the root `package.json`. Locally, use any pnpm installer that honours that field, such as Corepack (install it separately, because Node.js 26 doesn't bundle it); CI reads the same field through `pnpm/action-setup`.
- **Version management**: `pmOnFail: ignore` leaves the exact-version switch to the pnpm installer (such as Corepack) and avoids a second package-manager bootstrap document in `pnpm-lock.yaml`
- **Lockfile**: `pnpm-lock.yaml`
- **Workspaces**: defined in `pnpm-workspace.yaml` under `packages`
- **Dependency catalog**: shared versions live in the `catalog` block of `pnpm-workspace.yaml`; workspaces reference them with `"hono": "catalog:"`
- **Named catalogs**: `catalogs.<name>` in `pnpm-workspace.yaml` groups dependencies that need to move in lockstep but lag the default catalog. Workspaces reference them with `"astro": "catalog:astro"`. Current named catalogs:
    - `astro`: Astro 7 and the dependencies that must move with it. Holds `astro`, `@astrojs/check`, `@astrojs/cloudflare`, `@astrojs/compiler-rs`, TypeScript 6 for `astro check`.
- **Build scripts**: pnpm blocks dependency lifecycle scripts by default. Allowed ones are listed in the `allowBuilds` map of `pnpm-workspace.yaml` (`esbuild`, `msw`, `sharp`, `workerd`).
- **Supply-chain settings** (in `pnpm-workspace.yaml`; pnpm reads only auth/registry settings from `.npmrc`):
    - `minimumReleaseAge: 1440`: a 1-day cooldown; the lockfile won't resolve package versions younger than this. Expect dependency bumps to lag the absolute latest.
    - `minimumReleaseAgeExclude`: packages exempt from the cooldown, mostly the Vite+ (with the Oxlint, Oxfmt, and tsrs versions it pins), Vitest, Astro, and Cloudflare toolchain packages that move together. `vp migrate` maintains the Vite+ and Vitest entries.
    - `blockExoticSubdeps: true`: transitive dependencies may not use exotic specifiers (`git:`, tarball URLs); only direct dependencies can.

Run any script with `pnpm <script>`.

## Unified toolchain: Vite+

- **Version**: `vite-plus` is pinned to an exact version in the root pnpm catalog and referenced with `catalog:` in every workspace. Run `pnpm exec vp --version` to see it and the versions of the tools it bundles.
- **Config**: root `vite.config.ts` owns shared `fmt`, `lint`, root test projects, and repository tasks. Workspace `vite.config.ts` files own their `run.tasks`, Vite plugins, Pack settings, and package tests. `vp check`, `vp run`, `vp pack`, and `vp staged` read their blocks without running Vite plugin hooks, so write those settings directly in the block; a plugin cannot add or change them.
- **Commands**: existing `pnpm <script>` entrypoints delegate to `vp run`. Workspace tasks use `task:` names so scripts can delegate without conflicting with task names. Root-only tasks use `repo:` names.
- **Dependency resolution**: the default catalog aliases `vite` to `@voidzero-dev/vite-plus-core`. Root `vite@*` and `vitest@*` overrides keep integrations on the catalog versions. The alias's version tracks the bundled Vite (`8.4.2000` is Vite `8.4.2`), so packages that peer-depend on `vite` accept it without a peer rule. Workspaces do not declare `vitest`: `vite-plus` provides it, and the `vitest@*` override resolves the `vitest` peers of `@vitest/coverage-v8` and `@cloudflare/vitest-plugin` to the same version.
- **Cache**: `node_modules/.vite/task-cache` at the workspace root, already ignored with `node_modules/`. Clear it with `pnpm exec vp cache clean`.

### Run tasks

| Task                                 | Cached   | Dependencies                                           | Command                                           |
| ------------------------------------ | -------- | ------------------------------------------------------ | ------------------------------------------------- |
| `task:build`                         | yes      | Workspace dependency builds                            | `vp build`, `vp pack`, or `astro build`           |
| `task:cf-typegen`                    | no       | None                                                   | `cf workers types`                                |
| `repo:check`                         | yes      | Every workspace's `task:typecheck`                     | `vp check`, preserving formatting and lint checks |
| `task:deploy`, `task:deploy:preview` | no       | The Worker's build and type check                      | `cf deploy`, `cf previews deploy`                 |
| `task:dev`                           | no       | Workspace dependency builds                            | Vite+, Pack watch mode, or Astro                  |
| `task:preview`                       | no       | Workspace dependency builds                            | `vp preview` or `astro preview`                   |
| `repo:format`, `repo:lint`           | no       | None                                                   | `vp fmt`, `vp lint --fix`                         |
| `repo:test`                          | no       | None                                                   | `vp test run` across all JavaScript test projects |
| `task:test` and test variants        | selected | None                                                   | Vite+ tests                                       |
| `task:typecheck`                     | yes      | Workspace dependency builds and Worker type generation | Existing TypeScript compiler                      |

The root build runs up to ten tasks concurrently while respecting workspace dependencies. Astro uses `astro check` for `task:typecheck`, with type generation and dependency builds. The root `typecheck` command covers every package and Worker. Root development builds shared libraries first, then starts all watch tasks with `--parallel` so long-running dependency watchers do not block consumer servers. Individual workspace dev tasks still build their own dependencies. Worker builds exclude generated Cloudflare files from inputs. Astro also excludes generated `.astro/` inputs and its `node_modules/.astro/` incremental cache. Generated build artifacts remain cached outputs, while Astro's incremental cache and local Cloudflare state are not restored. Repository formatting and lint checks and TypeScript checks use Vite+ caching. The Listener, Result Fetch, and VLR Client test and coverage tasks cache their mocked unit tests. The root test suite and other test tasks always run, including live parser drift checks. Deployments, watch modes, and mutating commands also always run.

```bash
pnpm exec vp run -r task:build
pnpm exec vp run @workers/valor#task:build
pnpm exec vp run --filter '@vlr-gg/*' task:test
```

## TypeScript

Astro workspaces use TypeScript 6 from `catalog:astro` because `astro check` currently rejects TypeScript 7. Other workspaces use TypeScript 7.

- **Version**: `typescript` in the root catalog
- **Native compiler**: TypeScript 7's `tsc` is the Go-ported native compiler (formerly the separate `@typescript/native-preview` package and `tsgo` binary, now merged into the mainline `typescript` package)
- **Base config**: root `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `module: ESNext`, `moduleResolution: bundler`, `target: ESNext`, `noEmit`, `allowImportingTsExtensions`. Typecheck tasks pass `--noEmit`; Vite+ emits build artifacts and declarations
- **Reset types**: `@total-typescript/ts-reset` is loaded via `compilerOptions.types`
- **Per-workspace**: Each workspace maps its whole source tree with a single `package.json` import map entry, `"#/*": "./src/*"`, so `#/utils/log.ts`, `#/components/Card.tsx`, `#/styles/global.css`, and `#/assets/avatar.jpg?base64` all resolve without per-directory or per-extension entries. Import specifiers carry the file extension, which is why the root config enables `allowImportingTsExtensions`. Every workspace with tests also maps `"#/tests/*": "./__tests__/*"`, so test files reach both trees by alias; the longer key wins over `"#/*"` in both TypeScript and Rolldown, so the two coexist. Paths that are not module specifiers, such as a `new URL(..., import.meta.url)` base, stay relative. An import map applies only to imports. No TypeScript `paths` or Vite alias entry is needed.
- **Why extensions**: an extensionless map such as `"#/*": "./src/*.ts"` covers only one extension, and a fallback array such as `["./src/*.ts", "./src/*.tsx"]` is resolved differently by each tool: TypeScript walks the array until a file exists, while Node and Rolldown take the first entry only and fail on the rest. Putting the extension in the specifier is the one form TypeScript, Vite+/Rolldown, and Node all agree on. See [Node subpath patterns](https://nodejs.org/api/packages.html#subpath-patterns) and [TypeScript import-map resolution](https://www.typescriptlang.org/docs/handbook/modules/reference.html#packagejson-imports-and-self-name-imports).

## Formatting and linting

- Vite+ bundles Oxfmt and Oxlint. Run `pnpm exec vp --version` to see the installed versions.
- Shared configuration lives in the root `vite.config.ts` under `fmt` and `lint`.
- `lint` extends [`@cloudflare/oxlint-config`](https://github.com/cloudflare/oxlint-config) through its `vite-plus` entry. The preset enables type-aware rules, so `pnpm check` runs every workspace's `task:typecheck` first to build workspace packages and generate Cloudflare and Astro types. Repository rules and overrides in `vite.config.ts` take precedence over the preset.
- Oxfmt formats `.astro` files through the same commands. It uses the site's existing `@astrojs/compiler-rs` dependency and leaves Astro code fences in Markdown out of the opt-in.
- Existing formatting preferences, ignored fixtures, lint rules, and the custom `rules/plugin.mjs` plugin are preserved.
- Use `pnpm check`, `pnpm format`, and `pnpm lint`. Type checking remains a separate workspace task so the existing TypeScript compiler and framework checks retain their behavior.
- See [`STYLE_GUIDE.md`](./STYLE_GUIDE.md) for the rules.

## Tests: Vite+ Test

- Vite+ bundles its own Vitest (`pnpm exec vp --version` shows the version). The catalog pins `vitest` and `@vitest/coverage-v8` to that exact version, following the [Vitest ecosystem migration rules](https://viteplus.dev/guide/migrate-rules#vitest-ecosystem-packages); bump them together with `vite-plus`.
- Test code imports `vite-plus/test`. Test tasks have no build dependencies and consume workspace libraries through their built package exports. Run `pnpm build` before `pnpm test`, locally and in CI.
- The root `test.projects` includes every JavaScript workspace with tests, including Result Fetch and CF Careers Forwarder.
- Every workspace uses `vite.config.ts` for tasks and tests. Cloudflare Worker apps select test plugins, bindings, and migrations with `process.env.VITEST`; production plugins run otherwise. `lazyPlugins` skips plugin creation while Vite+ reads task, lint, or format configuration.
- `@cloudflare/vitest-plugin` runs Worker tests in Miniflare; package and Astro utility tests use Node where appropriate.
- HTTP mocking uses MSW. Tests live in `__tests__/` and use `*.test.ts` filenames.

## Libraries: Vite+ Pack

- `vp pack` uses Vite+'s bundled tsdown.
- Each shared package defines its settings in the `pack` block of `vite.config.ts`.
- ESM entrypoints, declarations, and `cloudflare:workers` externals are preserved.
- Library watch tasks use `vp pack --watch --no-clean`.
- Node.js must satisfy `engines.node` in the root `package.json`. `.node-version` pins the major version, which Cloudflare Workers Builds and CI read to pick their Node.js version.

## Cloudflare CLI: `cf`

- **Version**: `cf` in the root catalog
- **Config format**: `cloudflare.config.ts` per Worker
- **Generated types**: `.cloudflare/types/index.d.ts` via `pnpm cf-typegen`
- **Local secrets**: the Cloudflare Vite plugin reads a Worker's `.dev.vars` when it exists and its `.env` files otherwise. Both are gitignored; a tracked `.env.example` lists the names where a Worker has one. Production secrets are set with `cf workers secrets update <NAME>`.
- **Deploy**: root scripts `pnpm deploy:<worker>` and `pnpm preview:<worker>`, which run the Worker's `task:deploy` and `task:deploy:preview`

`cf deploy` and `cf previews deploy` build automatically, and the current CLI delegates Vite projects to `vite build` rather than `vp build`. Use the preceding workspace build instead by configuring Workers Builds commands like this (replace `pds` with the Worker name):

| Setting         | Command                                             |
| --------------- | --------------------------------------------------- |
| Build command   | `pnpm run build:pds`                                |
| Deploy command  | `pnpm run deploy:pds --prebuilt --mode production`  |
| Preview command | `pnpm run preview:pds --prebuilt --mode production` |

Set the build variable `CLOUDFLARE_PREVIEW_BUILD=true` on the **preview trigger only**. Leave it unset for production. Worker build tasks include this variable in `cache.env`, so it reaches the build process and production and preview outputs are cached separately. Preview output uses the preview bindings from `cloudflare.config.ts`; a production build cannot be uploaded as a preview. The deploy mode must match the recorded Build Output mode. See [Cloudflare's prebuilt and preview requirements](https://developers.cloudflare.com/cf/projects/#deploy-a-prebuilt-build), [per-trigger build variables](https://developers.cloudflare.com/workers/ci-cd/builds/api-reference/#manage-build-environment-variables), and [Vite+ task environment inputs](https://viteplus.dev/config/run#cacheenv).

## Vite plugin: `@cloudflare/vite-plugin`

- **Version**: `@cloudflare/vite-plugin` in the root catalog
- Bundles Workers with Vite, directly or through their framework integration

## Tailwind

- **Version**: Tailwind CSS 4, with `tailwindcss` and `@tailwindcss/vite` in the root catalog
- v4-style config (CSS-first); used by Workers with frontend assets

## Astro

Astro and its framework dependencies use the `astro` named catalog (`catalog:astro`). Vite shares the default catalog with the rest of the workspace.

- **Packages**: `astro`, the `@astrojs/cloudflare` adapter, the `@astrojs/check` type checker, and the `@astrojs/compiler-rs` compiler. `astro` and `@astrojs/cloudflare` track the `beta` dist-tag; `pnpm-lock.yaml` records the resolved versions.
- **TypeScript checker**: TypeScript 6, pinned exactly in `catalog:astro`, for Astro check compatibility.
- **Vite**: the default catalog's `vite` alias, shared with the Vite+ toolchain
- Used by `workers/site`

## className utilities

Used by Workers shipping a frontend to compose Tailwind class strings.

- `cnfast` (catalog): zero-dependency `cn` helper that replaces the former `clsx` and `tailwind-merge` pairing with byte-identical Tailwind-merge output. Imported directly from `cnfast` at each call site.

## Version bumping

- `bumpp` (catalog) for tagging package releases. No workspace depends on it yet.

## Patches

- `@atcute/identity-resolver` (used by `@getcirrus/pds`): accepts DID documents served as `application/did+json`. Without it, the PDS can't proxy to services such as Tangled and reports `DID not found`.
- To patch another, run `pnpm patch <pkg>`; pnpm writes the diff to `patches/` and wires it up via `patchedDependencies` in `pnpm-workspace.yaml`.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and every push to `main`, on GitHub-hosted runners with read-only permissions and no secrets. Node comes from `.node-version` and pnpm from `packageManager`. A newer push to a pull request cancels its older run.

- **Verify**: `pnpm install --frozen-lockfile`, then `pnpm check`, `pnpm typecheck`, `pnpm build`, `pnpm test`, and `pnpm -r test:coverage`. The coverage step fails when `@vitest/coverage-v8` drifts from the Vitest version Vite+ bundles. Before the tests it restores Vitest's transformed-module cache (`node_modules/.vitest-cache`) from the latest run with the same lockfile, so CI skips the transforms that run already did.
- **Deploy dry run (`<worker>`)**: one job per Worker. It runs the Workers Builds build command, then the deploy command with `--dry-run --no-provision`, so `cf` validates the build output without Cloudflare credentials. Keep this matrix in step with the Workers Builds commands above.
- **VLR drift (non-blocking)**: the live VLR.gg drift test, with `continue-on-error`. The other jobs set `SKIP_VLR_DRIFT=true` so a VLR.gg change can't fail them; set it locally to skip the live checks too.

## Agent configuration

Root and workspace instructions live in concise `AGENTS.md` files.
