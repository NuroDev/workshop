# Toolchain

The tools that build, check, test, and deploy the workshop monorepo.

## Package manager — pnpm

- **Version**: `pnpm@12.4.2` (pinned via `packageManager` in root `package.json`; provisioned by Corepack)
- **Version management**: `pmOnFail: ignore` leaves the exact-version switch to Corepack and avoids a second package-manager bootstrap document in `pnpm-lock.yaml`
- **Lockfile**: `pnpm-lock.yaml`
- **Workspaces**: defined in `pnpm-workspace.yaml` under `packages`
- **Dependency catalog**: shared versions live in the `catalog` block of `pnpm-workspace.yaml`; workspaces reference them with `"hono": "catalog:"`
- **Named catalogs**: `catalogs.<name>` in `pnpm-workspace.yaml` groups deps that need to move in lockstep but lag the default catalog. Referenced with `"vite": "catalog:astro"`. Current named catalogs:
    - `astro` — Astro 7 and the deps that must move with it. Holds `astro`, `@astrojs/check`, `@astrojs/cloudflare`, `@astrojs/compiler-rs`, and `vite`.
- **Build scripts**: pnpm blocks dependency lifecycle scripts by default. Allowed ones are listed in the `allowBuilds` map of `pnpm-workspace.yaml` (`esbuild`, `msw`, `sharp`, `workerd`).
- **Supply-chain settings** (in `pnpm-workspace.yaml`; pnpm reads only auth/registry settings from `.npmrc`):
    - `minimumReleaseAge: 1440` — a 1-day cooldown; the lockfile won't resolve package versions younger than this. Expect dep bumps to lag the absolute latest.
    - `blockExoticSubdeps: true` — transitive deps may not use exotic specifiers (`git:`, tarball URLs); only direct deps can.

Run any script with `pnpm <script>`.

## Monorepo orchestrator — Turborepo

- **Version**: `turbo@^2.10.6`
- **Config**: `turbo.json`
- **Cache TTL**: 7 days

### Pipeline tasks

| Task         | Cached         | Depends on           | Notes                                                |
| ------------ | -------------- | -------------------- | ---------------------------------------------------- |
| `build`      | yes            | `^build`             | Outputs to `build/`, `dist/`, `target/release/`      |
| `cf-typegen` | no             | —                    | Generates `.cloudflare/types/index.d.ts`             |
| `check`      | yes            | —                    | `oxfmt --check && oxlint`                            |
| `deploy`     | no             | `build`, `typecheck` | Per-worker via `cf deploy --cwd`                     |
| `dev`        | no, persistent | `^build`             | Long-running                                         |
| `format`     | yes            | —                    | `oxfmt`                                              |
| `lint`       | yes            | —                    | `oxlint --fix`                                       |
| `test`       | no             | `build`              | `vitest run`                                         |
| `typecheck`  | yes            | `^build`             | Per-workspace `tsc` (TypeScript 7's native compiler) |

UI mode: `stream` (parallel logs interleaved).

## TypeScript

- **Version**: `typescript@^7.0.2`
- **Native compiler**: TypeScript 7's `tsc` is the Go-ported native compiler (formerly the separate `@typescript/native-preview` package and `tsgo` binary, now merged into the mainline `typescript` package)
- **Base config**: root `tsconfig.json` — `strict`, `noUncheckedIndexedAccess`, `module: ESNext`, `moduleResolution: bundler`, `target: ESNext`
- **Reset types**: `@total-typescript/ts-reset` is loaded via `compilerOptions.types`
- **Per-workspace**: each workspace extends the root and adds its own `paths` (typically `~/* → ./src/*`)

## Formatter — oxfmt

- **Version**: `oxfmt@^0.60.0`
- **Config**: `.oxfmtrc.json`
- **Ignored**: generated/vendored paths (`dist`, `node_modules`, `target`, `crates`, …) plus drift-test HTML captures under `**/fixtures/html/snapshots/**` (raw VLR HTML the formatter can't parse)
- See [`STYLE_GUIDE.md`](./STYLE_GUIDE.md) for the rules

## Linter — oxlint

- **Version**: `oxlint@^1.75.0`
- **Config**: `.oxlintrc.json`
- **Plugins**: `import`, `jsx-a11y`, `react`, `typescript`, `unicorn`
- See [`STYLE_GUIDE.md`](./STYLE_GUIDE.md) for notable rules

## Test runner — Vitest

- **Version**: `vitest@^5.0.2` (catalog)
- **Coverage**: `@vitest/coverage-v8@^5.0.2` (catalog)
- **Workers pool**: `@cloudflare/vitest-plugin@1.3.0` PR preview runs Worker tests in Miniflare with the real Workers runtime (not Node)
- **Packages**: tests run in Node via Vitest's default pool
- **HTTP mocking**: `msw@^2.14.6`
- **Root config**: `vitest.config.ts`
- **Test file convention**: `__tests__/` directory, `*.test.ts` filenames

## Library builder — tsdown

- **Version**: `tsdown@^0.22.13` (catalog)
- Used for everything in `packages/` that publishes to npm
- Each package has its own `tsdown.config.ts` (or relies on package.json fields)
- `tsdown@0.22.0` dropped its bundled config loader (`unrun`) and now relies on the host runtime's native TypeScript support to load `tsdown.config.ts`. This needs Node 24+ (unflagged TS stripping); on older Node, tsdown falls back to the uninstalled `unrun` loader and the build dies with `Failed to import module "unrun"`. Two pins keep this working:
    - **`.node-version`** (repo root) = `24` — Cloudflare Workers Builds reads this (it defaults to Node 22.16 and does **not** read `engines.node`). This is what fixes CI builds.
    - **`engines.node: "^24"`** in root `package.json` — documents the requirement for local dev / contributors.

## Cloudflare CLI: `cf`

- **Version**: `cf@^1.0.0-beta.12` (catalog)
- **Config format**: `cloudflare.config.ts` per Worker
- **Generated types**: `.cloudflare/types/index.d.ts` via `pnpm cf-typegen`
- **Local secrets**: `.env` (templated by `.env.example`)
- **Deploy**: per-worker via `pnpm --filter @workers/<name> deploy` (root scripts: `deploy:<worker>`)

`cf deploy` and `cf previews deploy` build automatically. In Cloudflare Workers Builds, append `--prebuilt --mode production` to the production deploy command (for example, `pnpm run deploy:pds --prebuilt --mode production`) to reuse the preceding build. The mode must match the recorded Build Output mode. Preview deployments let `cf` create a preview build; a production build cannot be uploaded as a preview with `--prebuilt`. See [Cloudflare’s prebuilt and preview deployment requirements](https://developers.cloudflare.com/cf/projects/#deploy-a-prebuilt-build).

## Vite plugin — `@cloudflare/vite-plugin`

- **Version**: `beta` (catalog)
- Bundles Workers with Vite, directly or through their framework integration

## Tailwind

- **Version**: `tailwindcss@^4.3.3` + `@tailwindcss/vite@^4.3.3` (catalog)
- v4-style config (CSS-first); used by Workers with frontend assets

## Astro

All Astro deps live in the `astro` named catalog (`catalog:astro`) so the framework, its plugins, and Vite move together rather than drifting with the default catalog.

- **Version**: `astro@^7.1.3`
- **Cloudflare adapter**: `@astrojs/cloudflare@^14.1.4`
- **Type checker**: `@astrojs/check@^0.9.9`
- **Compiler**: `@astrojs/compiler-rs@^0.3.1`
- **Vite**: `vite@^8.1.5` — peer-pinned to Astro
- Used by `workers/site` and `workers/ios-app-landing`

## className utilities

Used by Workers shipping a frontend to compose Tailwind class strings.

- `cnfast@^0.0.8` (catalog) — zero-dependency `cn` helper that replaces the former `clsx` + `tailwind-merge` pairing with byte-identical Tailwind-merge output. Imported directly from `cnfast` at each call site.

## Database — Drizzle

- **ORM**: `drizzle-orm@^0.45.2` (catalog)
- **Migrations**: `drizzle-kit@^0.31.10` (catalog)
- Used with D1 for Workers

## Rust toolchain

- **Workspace**: `Cargo.toml` at the root
- **Members**: `crates/*`
- **Toolchain**: pinned in `rust-toolchain.toml`
- Built/tested via Turborepo: `pnpm build:rust`, `pnpm test:rust`

## Version bumping

- `bumpp@^11.0.1` (catalog) for tagging package releases

## Patches

- No patched dependencies currently.
- If one is needed, run `pnpm patch <pkg>`; pnpm writes the diff to `patches/` and wires it up via `patchedDependencies` in `pnpm-workspace.yaml`.

## Agent configuration

Repository-local skills live in `.agents/skills/`, plugins live in `.agents/plugins/`, and marketplace metadata lives in `.agents/plugins/marketplace.json` (layout in [`ARCHITECTURE.md`](./ARCHITECTURE.md#agent-configuration)). Root and workspace instructions live in concise `AGENTS.md` files.
