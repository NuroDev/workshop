# Toolchain

The tools that build, check, test, and deploy the workshop monorepo.

## Package manager — pnpm

- **Version**: `pnpm@11.2.2` (pinned via `packageManager` in root `package.json`; provisioned by Corepack)
- **Lockfile**: `pnpm-lock.yaml`
- **Workspaces**: defined in `pnpm-workspace.yaml` under `packages`
- **Dependency catalog**: shared versions live in the `catalog` block of `pnpm-workspace.yaml`; workspaces reference them with `"hono": "catalog:"`
- **Named catalogs**: `catalogs.<name>` in `pnpm-workspace.yaml` groups deps that need to move in lockstep but lag the default catalog. Referenced with `"vite": "catalog:astro"`. Current named catalogs:
    - `astro` — Astro 6 + its peer-pinned `vite@^7` (Astro doesn't yet support Vite 8). Holds `astro`, `@astrojs/check`, `@astrojs/cloudflare`, `@astrojs/compiler-rs`, and `vite`.
- **Build scripts**: pnpm blocks dependency lifecycle scripts by default. Allowed ones are listed in the `allowBuilds` map of `pnpm-workspace.yaml` (`esbuild`, `msw`, `sharp`, `workerd`).
- **Supply-chain settings** (in `pnpm-workspace.yaml`, since pnpm 11 only reads auth/registry settings from `.npmrc`):
    - `minimumReleaseAge: 4320` — a 3-day cooldown; the lockfile won't resolve package versions younger than this. Expect dep bumps to lag the absolute latest.
    - `blockExoticSubdeps: true` — transitive deps may not use exotic specifiers (`git:`, tarball URLs); only direct deps can.

Run any script with `pnpm <script>`.

## Monorepo orchestrator — Turborepo

- **Version**: `turbo@2.9.14`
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
- **Ignored**: generated/vendored paths (`dist`, `node_modules`, `target`, `crates`, …) plus drift-test HTML captures under `**/fixtures/html/snapshots/**` (raw VLR HTML the formatter can't parse)
- See [`style-guide.md`](./style-guide.md) for the rules

## Linter — oxlint

- **Version**: `oxlint@^1.71.0`
- **Config**: `.oxlintrc.json`
- **Plugins**: `import`, `jsx-a11y`, `react`, `typescript`, `unicorn`
- See [`style-guide.md`](./style-guide.md) for notable rules

### Type-aware pass — `typescript/no-deprecated`

`typescript/no-deprecated` is **type-aware**: it needs the TypeScript checker to resolve `@deprecated` tags on imported symbols. oxlint only runs type-aware rules when its experimental engine is on (`--type-aware` / `"typeAware": true`), which is powered by a separate binary, `oxlint-tsgolint@^0.23.0` (a direct root devDep alongside `oxlint`). Without it the rule silently loads as a no-op.

Enabling `typeAware` in the main `.oxlintrc.json` would also activate **every** type-aware rule in the enabled `correctness`/`suspicious` categories (`no-floating-promises`, `no-unsafe-type-assertion`, …) — a large unrelated surface. To stay scoped, type-aware linting lives in its own config, **`.oxlintrc.type-aware.json`**, which turns every category off and enables only `typescript/no-deprecated`:

- `pnpm lint:deprecated` runs it standalone (`oxlint --config .oxlintrc.type-aware.json`).
- `pnpm check` runs it as a third step after `oxfmt --check && oxlint`, so the deprecation gate is enforced wherever `check` runs. This adds the TypeScript compiler to that step (~4s), so `check` is meaningfully slower than the base oxlint pass.
- The two Astro workers (`site`, `ios-app-landing`) are excluded via `ignorePatterns` — their `astro/tsconfigs/strictest` base uses the `${configDir}` template, which tsgolint's native-preview engine can't parse (reported as `Invalid tsconfig`).
- `@discord/listener` is exempted via an `overrides` block: it intentionally marks its Durable Object lifecycle methods `@deprecated` to block external overrides, so internal self-use is expected (see that package's `CLAUDE.md`).
- See the 2026-06-30 decision for the full rationale.

## Test runner — Vitest

- **Version**: `vitest@^4.1.5` (catalog)
- **Coverage**: `@vitest/coverage-v8@^4.1.5` (catalog)
- **Workers pool**: `@cloudflare/vitest-pool-workers@^0.16.5` runs Worker tests in Miniflare with the real Workers runtime (not Node)
- **Packages**: tests run in Node via Vitest's default pool
- **HTTP mocking**: `msw@^2.14.5`
- **Root config**: `vitest.config.ts`
- **Test file convention**: `__tests__/` directory, `*.test.ts` filenames

## Library builder — tsdown

- **Version**: `tsdown@^0.22.0` (catalog)
- Used for everything in `packages/` that publishes to npm
- Each package has its own `tsdown.config.ts` (or relies on package.json fields)
- `tsdown@0.22.0` dropped its bundled config loader (`unrun`) and now relies on the host runtime's native TypeScript support to load `tsdown.config.ts`. This needs Node 24+ (unflagged TS stripping); on older Node, tsdown falls back to the uninstalled `unrun` loader and the build dies with `Failed to import module "unrun"`. Two pins keep this working:
    - **`.node-version`** (repo root) = `24` — Cloudflare Workers Builds reads this (it defaults to Node 22.16 and does **not** read `engines.node`). This is what fixes CI builds.
    - **`engines.node: "^24"`** in root `package.json` — documents the requirement for local dev / contributors.
    - See the 2026-05-23 decision for why Bun previously masked this (it ran the build natively, bypassing Node's TS loader).

## Cloudflare — wrangler

- **Version**: `wrangler@^4.91.0` (catalog)
- **Config format**: `wrangler.jsonc` per worker
- **Generated types**: `worker-configuration.d.ts` via `pnpm cf-typegen`
- **Local secrets**: `.dev.vars` (templated by `.dev.vars.example`)
- **Deploy**: per-worker via `wrangler deploy --cwd ./workers/<name>/` (root scripts: `deploy:foundation`, `deploy:pds`, `deploy:site`, `deploy:valor`)
- **Versions upload**: `versions:<name>` scripts mirror the deploy scripts

## Vite plugin — `@cloudflare/vite-plugin`

- **Version**: `^1.37.0` (catalog)
- Used by Workers that ship a frontend (e.g. with TailwindCSS)

## Tailwind

- **Version**: `tailwindcss@^4.3.0` + `@tailwindcss/vite@^4.3.0` (catalog)
- v4-style config (CSS-first); used by Workers with frontend assets

## Astro

All Astro deps live in the `astro` named catalog (`catalog:astro`) so the framework, its plugins, and Vite move together — Astro 6 doesn't support Vite 8, so Vite is pinned alongside it rather than in the default catalog.

- **Version**: `astro@^6.3.3`
- **Cloudflare adapter**: `@astrojs/cloudflare@^13.5.1`
- **Type checker**: `@astrojs/check@^0.9.9`
- **Compiler**: `@astrojs/compiler-rs@^0.1.10`
- **Vite**: `vite@^7.3.2` — peer-pinned to Astro
- Used by `workers/site` and `workers/ios-app-landing`

## className utilities

Used by Workers shipping a frontend to compose Tailwind class strings.

- `cnfast@^0.0.8` (catalog) — zero-dependency `cn` helper that replaces the former `clsx` + `tailwind-merge` pairing with byte-identical Tailwind-merge output. Imported directly from `cnfast` at each call site. See the 2026-06-24 decision.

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
