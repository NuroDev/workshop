# Decisions

Workshop-wide architecture decision log. Newest entries on top.

Format:

```
## YYYY-MM-DD — Title

**Context**: why this came up
**Decision**: what we chose
**Consequences**: what changes / what we accept
```

---

## 2026-06-30 — Adopt type-aware oxlint (`oxlint-tsgolint`) for `typescript/no-deprecated`, in a scoped config

**Context**: We wanted to enable `typescript/no-deprecated`. It is not a one-line config change: the rule is type-aware, so it only runs under oxlint's experimental type-aware engine (`--type-aware` / `"typeAware": true`), which requires the separate `oxlint-tsgolint` binary. Without it the rule loads as a silent no-op (`oxlint` reports `0 rules`), giving false confidence the codebase is clean. Worse, switching on `typeAware` in the main `.oxlintrc.json` also activates every _other_ type-aware rule in the enabled `correctness`/`suspicious` categories — `no-floating-promises`, `no-unsafe-type-assertion`, `await-thenable`, etc. — surfacing ~88 violations across the repo that are out of scope for this change.

**Decision**: Add `oxlint-tsgolint@^0.23.0` as a direct root devDep (alongside `oxlint`, not cataloged — mirrors how `oxlint` is pinned; `0.23.0` published 2026-05-18, clears the 3-day `minimumReleaseAge` cooldown, so no exclude entry). Keep `typeAware` **out** of the main `.oxlintrc.json` so the default `oxlint` pass stays fast and unflooded. Put type-aware linting in its own `.oxlintrc.type-aware.json` that disables all categories and enables only `typescript/no-deprecated`. Wire it in as `pnpm lint:deprecated` and as a third step of `pnpm check` (`oxfmt --check && oxlint && oxlint --config .oxlintrc.type-aware.json`). Two scoping carve-outs in that config:

- **Astro workers excluded** (`workers/site`, `workers/ios-app-landing`) via `ignorePatterns`: their `astro/tsconfigs/strictest` base uses the TS 5.5 `${configDir}` template in `include`/`exclude`, which tsgolint's native-preview engine rejects as `Invalid tsconfig`. Excluding them is a coverage gap; revisit if tsgolint gains `${configDir}` support.
- **`@discord/listener` exempted** via an `overrides` block: the package deliberately marks its DO lifecycle methods (`onStartup`, `onDispatch`, `setToken`, `gatewayHealth`, …) `@deprecated` to discourage external overrides, so its internal self-use trips the rule. These were the only `no-deprecated` hits in the repo; a package-scoped disable is cleaner than scattering identical inline disables. The trade-off is that genuine third-party deprecations in that one package go uncaught.

**Consequences**: `pnpm check` now also runs a type-aware pass, adding the TypeScript compiler (~4s) to that step — meaningfully slower than the base oxlint pass; that cost is the price of the rule. There is no separate CI lint job, so wiring it into `check` is what enforces it for contributors and Pullfrog runs. Today the rule catches zero violations outside the exempted package, but it guards against future use of deprecated third-party APIs (Workers types, `hono`, `drizzle-orm`, `zod`, etc.). Editor/LSP integration won't flag deprecations live (the second config isn't the default), an accepted trade-off for keeping the main pass fast and scoped.

---

## 2026-06-24 — Replace `clsx` + `tailwind-merge` with `cnfast`

**Context**: All three frontend workers (`site`, `ios-app-landing`, `foundation`) shipped an identical `~/utils/cn.ts` wrapping `clsx` + `tailwind-merge`. `cnfast` is a single zero-dependency package that exports a drop-in `cn(...args: ClassValue[])` with byte-identical Tailwind-merge output and ships its own types, so it collapses two deps into one with no call-site churn.

**Decision**: Add `cnfast` to the default catalog and import `cn` directly from `cnfast` at every call site, deleting the per-worker `~/utils/cn.ts` shims entirely (no re-export indirection). Drop `clsx` and `tailwind-merge` from all three workers (including `foundation`'s direct `clsx@^2.1.1` pin) and from the catalog. The former `cn` unit tests in `site` and `ios-app-landing` (`p-2 p-4 → p-4`, object notation, falsy-drop) only exercised `cnfast`'s own merge behaviour once the local wrapper was gone, so they were removed as tautological; both workers' vitest configs set `passWithNoTests` since `cn` was their only suite. `ios-app-landing` had no production `cn` call sites at all (the shim was test-only), so it drops `cnfast` from its dependencies entirely; `cnfast` remains a direct dependency only of `site` and `foundation`.

**Consequences**: `clsx` and `tailwind-merge` are fully removed from the repo. `cnfast@0.0.8` published 2026-06-22 — inside the 3-day `minimumReleaseAge` cooldown at adoption time — so it is pinned in `minimumReleaseAgeExclude`, accepting the supply-chain tradeoff of adopting a young `0.0.x` release. Drop the exclusion entry once a later `cnfast` version clears the cooldown organically.

---

## 2026-05-23 — Pin Node 24 for Workers Builds via `.node-version` (post-pnpm `unrun` regression)

**Context**: After the Bun → pnpm switch, the workers that build a `tsdown` workspace package in CI (`foundation` → `@workers/utils`, `site` → `@discord/listener`, `valor` → `@result/fetch` + `@vlr-gg/*` + `@workers/utils`) started failing to deploy with `Failed to import module "unrun"`. The workers that don't build a tsdown package (`pds`, `ios-app-landing`) deployed fine. This is the same tsdown-0.22 / native-TS issue as the 2026-05-13 entry, which we thought was solved by pinning `engines.node` to `^24`.

**Decision**: Add a repo-root `.node-version` file pinning Node `24`. Correcting the 2026-05-13 entry: **Cloudflare Workers Builds does not read `engines.node`** — it defaults to Node 22.16.0 and only honours `.nvmrc` / `.node-version` files or the `NODE_VERSION` build variable. The earlier builds were green not because of `engines.node` but because Cloudflare detected the Bun lockfile and ran the build _with Bun_, which executes `.ts` config files natively and never touches Node's TS loader. Switching to pnpm dropped the builds onto plain Node 22.16, which lacks unflagged TS stripping, so tsdown fell back to the (uninstalled) `unrun` loader. `engines.node: "^24"` stays in `package.json` as local-dev/intent documentation, but `.node-version` is what actually fixes the build environment.

**Consequences**: All Workers Builds now run on Node 24, matching local dev. If Cloudflare's per-worker _root directory_ turns out not to pick up the repo-root `.node-version`, the fallback is a `NODE_VERSION=24` build variable on each affected Worker (dashboard → Settings → Build). Re-deploy the three failing workers to pick up the change.

---

## 2026-05-22 — Switch package manager from Bun to pnpm

**Context**: The monorepo used Bun as its package manager (`packageManager: bun@1.3.14`). We decided to standardise on pnpm instead.

**Decision**: Adopt pnpm 11 (`packageManager: pnpm@11.2.2`, provisioned by Corepack). Move the workspace globs and dependency catalogs out of `package.json`'s `workspaces` object into `pnpm-workspace.yaml` — the `catalog:` / `catalog:astro` reference protocol is identical, so no workspace `package.json` needed changing. Use pnpm's default isolated (symlinked) `node_modules`. Allow dependency build scripts explicitly via the `allowBuilds` map (`esbuild`, `msw`, `sharp`, `workerd`), since pnpm blocks lifecycle scripts by default. Deleted `bun.lock`, `bunfig.toml`, and `.npmrc` — pnpm 11 reads only auth/registry settings from `.npmrc`, so the supply-chain settings moved into `pnpm-workspace.yaml` as `minimumReleaseAge: 4320` (the 3-day cooldown, replacing `bunfig`'s `minimumReleaseAge` and `.npmrc`'s `minimum-release-age`) and `blockExoticSubdeps: true`. No dependency patches were in use, so nothing to port.

**Consequences**: Scripts now run via `pnpm <script>` (not `bun run <script>`); local dev runs through the host Node (see the Node `^24` decision below). `pnpm-lock.yaml` replaces `bun.lock`. New native/binary deps will be blocked until added to `allowBuilds`. The `minimumReleaseAge` cooldown now keeps the lockfile on package versions at least 3 days old — when bumping deps, expect resolution to lag the absolute latest. Corepack must be enabled (`corepack enable`) for the pinned pnpm version to be used.

---

## 2026-05-13 — Pin `engines.node` to `^24` to satisfy tsdown 0.22's TS config loader

**Context**: `tsdown@0.22.0` (2026-05-07) dropped its bundled `unrun` config loader in favour of relying on the host runtime's native TypeScript support. Cloudflare Workers Builds was provisioning Node 22.16.0, which only supports type stripping behind `--experimental-strip-types`. tsdown's `auto` loader detected the missing native TS support, tried to fall back to `unrun`, and failed (since it's now an optional peer dep that nothing installs). Every package with a `tsdown.config.ts` started failing to build with `Failed to import module "unrun"` — taking down all worker deployments.

**Decision**: Pin `engines.node` in the root `package.json` to `^24`. Node 24 is the current Active LTS and enables native TS stripping by default (landed unflagged in 23.6), so tsdown can load TS configs without needing `unrun` or `tsx`. Cloudflare Workers Builds reads `engines.node` and provisions a matching Node version. Considered the alternative of adding `unrun: catalog:` as a devDep alongside every `tsdown` usage and rejected it — pinning the build environment is one change instead of N, and matches the direction the wider Node ecosystem is moving (native TS on by default).

**Consequences**: All build _and_ local-dev environments (CI, contributor laptops) must run Node 24+ — pnpm runs scripts through the host Node, so there's no separate runtime to shield local dev. If a future tsdown release re-bundles a loader or if Node's TS support regresses, revisit. New packages with TS tsdown configs need no extra dep — documented in `plans/toolchain.md`.

---

## 2026-05-05 — Split Astro deps into a named `astro` catalog

**Context**: Astro 6 and its `@astrojs/*` peers require `vite@^7`; Vite 8 isn't supported yet. Putting `vite` in the default catalog risks an unrelated worker bumping it to v8 and breaking the Astro workers (`site`, `ios-app-landing`).

**Decision**: Introduce a named catalog `astro` (`workspaces.catalogs.astro`) holding `astro`, `@astrojs/check`, `@astrojs/cloudflare`, `@astrojs/compiler-rs`, and `vite`. Astro workers reference these as `catalog:astro`. Generic shared deps (`clsx`, `tailwind-merge`, `tailwindcss`, etc.) stay in the default catalog.

**Consequences**: The Astro stack moves in lockstep — bumping `astro` automatically signals that the catalog's `vite` should be reviewed. Non-Astro workers can adopt a newer Vite via the default catalog without dragging Astro along. New named catalogs can follow the same pattern when other framework families need lockstep version pinning.

---

## 2026-05-01 — Renamed `@valor/*` package scope to `@vlr-gg/*`

**Context**: Two library packages (`parser`, `vlr-client`) were scoped under `@valor/*`, which collided semantically with the consuming `@workers/valor` worker package and the Cloudflare Worker named `valor`. The libraries are about VLR.gg (the data source), not about the Valor worker (the consumer).

**Decision**: Rename the scope from `@valor` to `@vlr-gg`. The package directory moves to `packages/@vlr-gg/`. The `valor` Cloudflare Worker, the `@workers/valor` package, the `workers/valor/` directory, and the `deploy:valor` script all stay as-is.

**Consequences**: All imports of `@valor/parser` / `@valor/vlr-client` move to `@vlr-gg/parser` / `@vlr-gg/vlr-client`. Workspace dep declarations and the root workspace glob update accordingly. Disambiguates the libraries (data-source-named) from the worker (project-named). Future VLR.gg-related libraries naturally fit under the same scope.

---

## 2026-05-01 — Adopted `plans/` structure across the monorepo

**Context**: Per-workspace `CLAUDE.md` files were mixing architecture, conventions, and ad-hoc notes. There was no dedicated home for forward-looking work (roadmaps, decisions, testing strategy) and no consistent shape across packages and workers.

**Decision**: Introduce a `plans/` directory at every tier (root, each worker, each package). `CLAUDE.md` becomes a slim index that links into `plans/*.md`. File sets per tier:

- Root: `structure.md`, `style-guide.md`, `toolchain.md`, `decisions.md`
- Worker: `architecture.md`, `roadmap.md`, `testing.md`, `decisions.md`
- Package: `api.md`, `roadmap.md`, `decisions.md`

**Consequences**: Detail moves out of `CLAUDE.md` and into purpose-split `plans/*.md` files. Claude Code still auto-loads each `CLAUDE.md` for context but agents and humans can pull richer detail on demand. New packages and workers must follow the convention.
