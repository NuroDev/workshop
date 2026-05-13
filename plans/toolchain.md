# Toolchain

The tools that build, check, test, and deploy the workshop monorepo.

## Package manager — Bun

- **Version**: `bun@1.3.10` (pinned via `packageManager` in root `package.json`)
- **Lockfile**: `bun.lock`
- **Workspaces**: defined in root `package.json` under `workspaces.packages`
- **Dependency catalog**: shared versions live in `workspaces.catalog`; workspaces reference them with `"hono": "catalog:"`
- **Named catalogs**: `workspaces.catalogs.<name>` groups deps that need to move in lockstep but lag the default catalog. Referenced with `"vite": "catalog:astro"`. Current named catalogs:
    - `astro` — Astro 6 + its peer-pinned `vite@^7` (Astro doesn't yet support Vite 8). Holds `astro`, `@astrojs/check`, `@astrojs/cloudflare`, `@astrojs/compiler-rs`, and `vite`.

Run any script with `bun run <script>`.

## Monorepo orchestrator — Turborepo

- **Version**: `turbo@2.9.12`
- **Config**: `turbo.json`
- **Cache TTL**: 7 days

### Pipeline tasks

| Task         | Cached         | Depends on           | Notes                                                        |
| ------------ | -------------- | -------------------- | ------------------------------------------------------------ |
| `build`      | yes            | `^build`             | Outputs to `build/`, `dist/`, `target/release/`              |
| `cf-typegen` | no             | —                    | Generates `worker-configuration.d.ts`                        |
| `check`      | yes            | —                    | `oxfmt --check && oxlint`                                    |
| `deploy`     | no             | `build`, `typecheck` | Per-worker via `wrangler deploy --cwd`                       |
| `dev`        | no, persistent | `^build`             | Long-running                                                 |
| `format`     | yes            | —                    | `oxfmt`                                                      |
| `lint`       | yes            | —                    | `oxlint --fix`                                               |
| `test`       | no             | `build`              | `vitest run`                                                 |
| `typecheck`  | yes            | `^build`             | Per-workspace `tsc` (currently `@typescript/native-preview`) |

UI mode: `stream` (parallel logs interleaved).

## TypeScript

- **Version**: `typescript@^6.0.3`
- **Native preview compiler**: `@typescript/native-preview@7.0.0-dev.*` is installed at the root for faster typecheck
- **Base config**: root `tsconfig.json` — `strict`, `noUncheckedIndexedAccess`, `module: ESNext`, `moduleResolution: bundler`, `target: ESNext`
- **Reset types**: `@total-typescript/ts-reset` is loaded via `compilerOptions.types`
- **Per-workspace**: each workspace extends the root and adds its own `paths` (typically `~/* → ./src/*`)

## Formatter — oxfmt

- **Version**: `oxfmt@^0.48.0`
- **Config**: `.oxfmtrc.json`
- See [`style-guide.md`](./style-guide.md) for the rules

## Linter — oxlint

- **Version**: `oxlint@^1.62.0`
- **Config**: `.oxlintrc.json`
- **Plugins**: `import`, `jsx-a11y`, `react`, `typescript`, `unicorn`
- See [`style-guide.md`](./style-guide.md) for notable rules

## Test runner — Vitest

- **Version**: `vitest@^4.1.5` (catalog)
- **Coverage**: `@vitest/coverage-v8@^4.1.5` (catalog)
- **Workers pool**: `@cloudflare/vitest-pool-workers@^0.16.3` runs Worker tests in Miniflare with the real Workers runtime (not Node)
- **Packages**: tests run in Node via Vitest's default pool
- **HTTP mocking**: `msw@^2.14.5`
- **Root config**: `vitest.config.ts`
- **Test file convention**: `__tests__/` directory, `*.test.ts` filenames

## Library builder — tsdown

- **Version**: `tsdown@^0.22.0` (catalog)
- Used for everything in `packages/` that publishes to npm
- Each package has its own `tsdown.config.ts` (or relies on package.json fields)
- `tsdown@0.22.0` dropped its bundled config loader (`unrun`) and now relies on the host runtime's native TypeScript support to load `tsdown.config.ts`. The root `package.json` pins `engines.node` to `^24` so CI environments (e.g. Cloudflare Workers Builds) provision a Node version with native TS stripping enabled by default — avoiding the need to add `unrun` (or `tsx`) as an explicit dep in every package

## Cloudflare — wrangler

- **Version**: `wrangler@^4.90.0` (catalog)
- **Config format**: `wrangler.jsonc` per worker
- **Generated types**: `worker-configuration.d.ts` via `bun run cf-typegen`
- **Local secrets**: `.dev.vars` (templated by `.dev.vars.example`)
- **Deploy**: per-worker via `wrangler deploy --cwd ./workers/<name>/` (root scripts: `deploy:foundation`, `deploy:pds`, `deploy:site`, `deploy:valor`)
- **Versions upload**: `versions:<name>` scripts mirror the deploy scripts

## Vite plugin — `@cloudflare/vite-plugin`

- **Version**: `^1.36.3` (catalog)
- Used by Workers that ship a frontend (e.g. with TailwindCSS)

## Tailwind

- **Version**: `tailwindcss@^4.3.0` + `@tailwindcss/vite@^4.3.0` (catalog)
- v4-style config (CSS-first); used by Workers with frontend assets

## Astro

All Astro deps live in the `astro` named catalog (`catalog:astro`) so the framework, its plugins, and Vite move together — Astro 6 doesn't support Vite 8, so Vite is pinned alongside it rather than in the default catalog.

- **Version**: `astro@^6.3.1`
- **Cloudflare adapter**: `@astrojs/cloudflare@^13.5.0`
- **Type checker**: `@astrojs/check@^0.9.9`
- **Compiler**: `@astrojs/compiler-rs@^0.1.10`
- **Vite**: `vite@^7.3.2` — peer-pinned to Astro
- Used by `workers/site` and `workers/ios-app-landing`

## className utilities

Used by Workers shipping a frontend to compose Tailwind class strings.

- `clsx@^2.1.1` (catalog)
- `tailwind-merge@^3.5.0` (catalog)

## Database — Drizzle

- **ORM**: `drizzle-orm@^0.45.2` (catalog)
- **Migrations**: `drizzle-kit@^0.31.10` (catalog)
- Used with D1 for Workers

## Rust toolchain

- **Workspace**: `Cargo.toml` at the root
- **Members**: `crates/*`
- **Toolchain**: pinned in `rust-toolchain.toml`
- Built/tested via Turborepo: `bun run build:rust`, `bun run test:rust`

## Version bumping

- `bumpp@^11.0.1` (catalog) for tagging package releases

## Patches

- `patches/` holds Bun patch files
- `package.json` → `patchedDependencies` wires them up
- Current patches: `@getcirrus/pds@0.14.0`
