# Toolchain

The tools that build, check, test, and deploy the workshop monorepo.

## Package manager: pnpm

- **Version**: `pnpm@12.9.1` (pinned via `packageManager` in root `package.json`; provisioned by Corepack)
- **Version management**: `pmOnFail: ignore` leaves the exact-version switch to Corepack and avoids a second package-manager bootstrap document in `pnpm-lock.yaml`
- **Lockfile**: `pnpm-lock.yaml`
- **Workspaces**: defined in `pnpm-workspace.yaml` under `packages`
- **Dependency catalog**: shared versions live in the `catalog` block of `pnpm-workspace.yaml`; workspaces reference them with `"hono": "catalog:"`
- **Named catalogs**: `catalogs.<name>` in `pnpm-workspace.yaml` groups deps that need to move in lockstep but lag the default catalog. Referenced with `"astro": "catalog:astro"`. Current named catalogs:
    - `astro`: Astro 7 and the deps that must move with it. Holds `astro`, `@astrojs/check`, `@astrojs/cloudflare`, `@astrojs/compiler-rs`, TypeScript 6 for `astro check`.
- **Build scripts**: pnpm blocks dependency lifecycle scripts by default. Allowed ones are listed in the `allowBuilds` map of `pnpm-workspace.yaml` (`esbuild`, `msw`, `sharp`, `workerd`).
- **Supply-chain settings** (in `pnpm-workspace.yaml`; pnpm reads only auth/registry settings from `.npmrc`):
    - `minimumReleaseAge: 1440`: a 1-day cooldown; the lockfile won't resolve package versions younger than this. Expect dep bumps to lag the absolute latest.
    - `blockExoticSubdeps: true`: transitive deps may not use exotic specifiers (`git:`, tarball URLs); only direct deps can.

Run any script with `pnpm <script>`.

## Unified toolchain: Vite+

- **Version**: `vite-plus@1.0.0`, pinned in the root pnpm catalog and referenced with `catalog:` in every workspace.
- **Config**: root `vite.config.ts` owns shared `fmt`, `lint`, root test projects, and repository tasks. Workspace `vite.config.ts` files own their `run.tasks`, Vite plugins, Pack settings, and package tests.
- **Commands**: existing `pnpm <script>` entrypoints delegate to `vp run`. Workspace tasks use `task:` names so scripts can delegate without conflicting with task names. Root-only tasks use `repo:` names.
- **Dependency resolution**: `vite` resolves to `npm:@voidzero-dev/vite-plus-core@1.0.0` from the default catalog. Root `vite@*` and `vitest@*` overrides keep integrations on the bundled versions. Vite peer ranges accept the core alias's version.
- **Supply-chain settings**: the requested Vite+ release and its core alias are exempt from the release-age cooldown; other packages retain the existing policy.
- **Cache**: `node_modules/.vite/task-cache` at the workspace root, already ignored with `node_modules/`. Clear it with `pnpm exec vp cache clean`.

### Run tasks

| Task                                 | Cached   | Dependencies                                           | Command                                           |
| ------------------------------------ | -------- | ------------------------------------------------------ | ------------------------------------------------- |
| `task:build`                         | yes      | Workspace dependency builds                            | `vp build`, `vp pack`, or `astro build`           |
| `task:cf-typegen`                    | no       | None                                                   | `cf workers types`                                |
| `repo:check`                         | yes      | None                                                   | `vp check`, preserving formatting and lint checks |
| `task:deploy`, `task:deploy:preview` | no       | Build and available type checks                        | `cf deploy`, `cf previews deploy`                 |
| `task:dev`                           | no       | Workspace dependency builds                            | Vite+, Pack watch mode, or Astro                  |
| `repo:format`, `repo:lint`           | no       | None                                                   | `vp fmt`, `vp lint --fix`                         |
| `repo:test`                          | no       | None                                                   | `vp test run` across all JavaScript test projects |
| `task:test` and test variants        | selected | None                                                   | Vite+ tests                                       |
| `task:typecheck`                     | yes      | Workspace dependency builds and Worker type generation | Existing TypeScript compiler                      |

The root build runs up to ten tasks concurrently while respecting workspace dependencies. Astro uses `astro check` for `task:typecheck`, with type generation and dependency builds. The root `typecheck` command covers every package, Worker, and Rust crate. Root development builds shared libraries first, then starts all watch tasks with `--parallel` so long-running dependency watchers do not block consumer servers. Individual workspace dev tasks still build their own dependencies. Worker builds exclude generated Cloudflare files from inputs, Astro also excludes generated `.astro/` inputs and its `node_modules/.astro/` incremental cache, and Foundation excludes its generated route tree; generated build artifacts remain cached outputs, while Astro's incremental cache and local Cloudflare state are not restored. Foundation type checks also depend on its own build for generated route and Worker types. Repository formatting/lint checks and TypeScript checks use Vite+ caching. Cargo release builds cache `target/release/` with Vite+, excluding `target/` from inputs. Other Cargo tasks retain Cargo's incremental caching without Vite+ caching. The Listener, Result Fetch, and VLR Client test and coverage tasks cache their mocked unit tests. The root test suite and other test tasks always run, including live parser drift checks. Deployments, watch modes, and mutating commands also always run.

```bash
pnpm exec vp run -r task:build
pnpm exec vp run @workers/valor#task:build
pnpm exec vp run --filter '@vlr-gg/*' task:test
```

## TypeScript

Astro workspaces use `typescript@6.0.3` from `catalog:astro` because `astro check` currently rejects TypeScript 7. Other workspaces retain TypeScript 7.

- **Version**: `typescript@^7.0.2`
- **Native compiler**: TypeScript 7's `tsc` is the Go-ported native compiler (formerly the separate `@typescript/native-preview` package and `tsgo` binary, now merged into the mainline `typescript` package)
- **Base config**: root `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `module: ESNext`, `moduleResolution: bundler`, `target: ESNext`. Typecheck tasks pass `--noEmit`; Vite+ emits build artifacts and declarations
- **Reset types**: `@total-typescript/ts-reset` is loaded via `compilerOptions.types`
- **Per-workspace**: Each top-level source directory gets its own `package.json` import map, such as `"#components/*": "./src/components/*.tsx"` or `"#lib/*": "./src/lib/*.ts"`. Referenced files at the source root get explicit entries, such as `"#constants": "./src/constants.ts"`. TypeScript and Vite+ resolve these maps natively. TS/TSX imports omit the extension supplied by the map, such as `#lib/theme` or `#db/index`; Astro and asset imports retain extensions. Directories with mixed extensions use more specific mappings where needed, such as `"#components/*.astro": "./src/components/*.astro"`. No TypeScript `paths` or Vite alias entry is needed. See [Node subpath patterns](https://nodejs.org/api/packages.html#subpath-patterns) and [TypeScript import-map resolution](https://www.typescriptlang.org/docs/handbook/modules/reference.html#packagejson-imports-and-self-name-imports).

## Formatting and linting

- Vite+ bundles `oxfmt@0.70.0` and `oxlint@1.85.0`.
- Shared configuration lives in the root `vite.config.ts` under `fmt` and `lint`.
- Existing formatting preferences, ignored fixtures, lint rules, and the custom `rules/plugin.mjs` plugin are preserved.
- Use `pnpm check`, `pnpm format`, and `pnpm lint`. Type checking remains a separate workspace task so the existing TypeScript compiler and framework checks retain their behavior.
- See [`STYLE_GUIDE.md`](./STYLE_GUIDE.md) for the rules.

## Tests: Vite+ Test

- Vite+ bundles `vitest@5.0.1`; `@vitest/coverage-v8` is pinned to the same version, following the [Vitest ecosystem migration rules](https://viteplus.dev/guide/migrate-rules#vitest-ecosystem-packages).
- Test code imports `vite-plus/test`. Test tasks have no build dependencies and consume workspace libraries through their built package exports. Run `pnpm build` before `pnpm test`, locally and in CI.
- Cloudflare integrations retain a direct `vitest` dependency to satisfy their peer requirements.
- The root `test.projects` includes every JavaScript workspace with tests, including Result Fetch and CF Careers Forwarder.
- Every workspace uses `vite.config.ts` for tasks and tests. Cloudflare Worker apps select test plugins, bindings, and migrations with `process.env.VITEST`; production plugins run otherwise. `lazyPlugins` skips plugin creation while Vite+ reads task, lint, or format configuration.
- `@cloudflare/vitest-plugin` runs Worker tests in Miniflare; package and Astro utility tests use Node where appropriate.
- HTTP mocking uses MSW. Tests live in `__tests__/` and use `*.test.ts` filenames.

## Libraries: Vite+ Pack

- `vp pack` uses Vite+'s bundled tsdown 0.23.
- Each shared package defines its settings in the `pack` block of `vite.config.ts`.
- ESM entrypoints, declarations, and `cloudflare:workers` externals are preserved.
- Library watch tasks use `vp pack --watch --no-clean`.
- Node `^24.11.0` is required locally. `.node-version` remains `24` for Cloudflare Workers Builds.

## Cloudflare CLI: `cf`

- **Version**: `cf@^1.0.0-beta.12` (catalog)
- **Config format**: `cloudflare.config.ts` per Worker
- **Generated types**: `.cloudflare/types/index.d.ts` via `pnpm cf-typegen`
- **Local secrets**: `.env` (templated by `.env.example`)
- **Deploy**: per-worker via `pnpm --filter @workers/<name> deploy` (root scripts: `deploy:<worker>`)

`cf deploy` and `cf previews deploy` build automatically, and the current CLI delegates Vite projects to `vite build` rather than `vp build`. Use the preceding workspace build instead by configuring Workers Builds commands like this (replace `pds` with the Worker name):

| Setting         | Command                                             |
| --------------- | --------------------------------------------------- |
| Build command   | `pnpm run build:pds`                                |
| Deploy command  | `pnpm run deploy:pds --prebuilt --mode production`  |
| Preview command | `pnpm run preview:pds --prebuilt --mode production` |

Set the build variable `CLOUDFLARE_PREVIEW_BUILD=true` on the **preview trigger only**. Leave it unset for production. Worker build tasks include this variable in `cache.env`, so it reaches the build process and production and preview outputs are cached separately. Preview output uses the preview bindings from `cloudflare.config.ts`; a production build cannot be uploaded as a preview. The deploy mode must match the recorded Build Output mode. See [Cloudflare’s prebuilt and preview requirements](https://developers.cloudflare.com/cf/projects/#deploy-a-prebuilt-build), [per-trigger build variables](https://developers.cloudflare.com/workers/ci-cd/builds/api-reference/#manage-build-environment-variables), and [Vite+ task environment inputs](https://viteplus.dev/config/run#cacheenv).

## Vite plugin: `@cloudflare/vite-plugin`

- **Version**: `beta` (catalog)
- Bundles Workers with Vite, directly or through their framework integration

## Tailwind

- **Version**: `tailwindcss@^4.3.3` + `@tailwindcss/vite@^4.3.3` (catalog)
- v4-style config (CSS-first); used by Workers with frontend assets

## Astro

Astro and its framework dependencies use the `astro` named catalog (`catalog:astro`). Vite shares the default catalog with the rest of the workspace.

- **Version**: `astro@^7.1.3`
- **Cloudflare adapter**: `@astrojs/cloudflare@^14.1.4`
- **Type checker**: `@astrojs/check@^0.9.9`
- **Compiler**: `@astrojs/compiler-rs@^0.3.1`
- **TypeScript checker**: `typescript@6.0.3` for Astro check compatibility.
- **Vite**: `npm:@voidzero-dev/vite-plus-core@1.0.0`, shared with the Vite+ toolchain
- Used by `workers/site`

## className utilities

Used by Workers shipping a frontend to compose Tailwind class strings.

- `cnfast@^0.0.8` (catalog): zero-dependency `cn` helper that replaces the former `clsx` + `tailwind-merge` pairing with byte-identical Tailwind-merge output. Imported directly from `cnfast` at each call site.

## Database: Drizzle

- **ORM**: `drizzle-orm@^0.45.2` (catalog)
- **Migrations**: `drizzle-kit@^0.31.10` (catalog)
- Used with D1 for Workers

## Rust toolchain

- **Workspace**: `Cargo.toml` at the root
- **Members**: `crates/*`
- **Toolchain**: pinned in `rust-toolchain.toml`
- Built/tested via Vite+ tasks: `pnpm build:rust`, `pnpm test:rust`

## Version bumping

- `bumpp@^11.0.1` (catalog) for tagging package releases

## Patches

- No patched dependencies currently.
- If one is needed, run `pnpm patch <pkg>`; pnpm writes the diff to `patches/` and wires it up via `patchedDependencies` in `pnpm-workspace.yaml`.

## Agent configuration

All project skills are checked into `.agents/skills/` and ready to use after cloning. Use [`npx skills`](https://github.com/vercel-labs/skills) to install or update upstream skills as needed, with CLI version 1.7.2 pinned in the root update script. `skills-lock.json` records upstream sources and content hashes. Root and workspace instructions live in concise `AGENTS.md` files.

```bash
pnpm skills:update # Update upstream skills and skills-lock.json when needed
```

Review and commit changes to `.agents/skills/` and `skills-lock.json` together after installing or updating. The checked-in files preserve the selected versions. All files under `.agents/skills/` and the generated lockfile are excluded from repository formatting so their original contents and hashes stay intact.

Installed upstream skills:

- [`DietrichGebert/ponytail`](https://github.com/DietrichGebert/ponytail): `ponytail`, `ponytail-audit`, `ponytail-debt`, `ponytail-gain`, `ponytail-help`, `ponytail-review`.
- [`mattpocock/skills`](https://github.com/mattpocock/skills): `improve-codebase-architecture`, `grill-me`, `grill-with-docs`, plus required `codebase-design`, `domain-modeling`, and `grilling`.
- [`emilkowalski/skills`](https://github.com/emilkowalski/skills): `animate`, `animate-expo`, `animation-performance`, `animation-vocabulary`, `apple-design`, `ask-sonner`, `break-ui`, `emil-design-eng`, `find-animation-opportunities`, `improve-animations`, `mobile-native`, `pick-ui-library`, `prototype`, `review-animations`, and `write-swift`.

Their MIT notices are preserved in `.agents/skills/LICENSE-ponytail`, `.agents/skills/LICENSE-mattpocock`, and `.agents/skills/LICENSE-emilkowalski`, respectively.

Ponytail remains active for coding tasks through the root `AGENTS.md` instruction.

To add a skill, run `npx --yes skills@1.7.2 add <owner/repo> --skill <name> --agent codex --yes`, include any skills it requires, and commit the skill files and updated lockfile.
