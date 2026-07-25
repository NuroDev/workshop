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

## 2026-07-25 — `examples/` tier for runnable consumer-style projects

**Context**: nanoflare needed a demonstration that reads like an external user's project, not another workshop package, and that provably keeps working.

**Decision**: Added an `examples/` workspace tier (glob `./examples/*`), starting with `@examples/hello-worker`: a plain worker project depending on `nanoflare: workspace:*` with a zero-config `pnpm dev` script. Examples are exempt from the plans convention (a `README.md` with run instructions instead of `CLAUDE.md` + `plans/`, no `~/` alias) but each ships a test proving it works, wired into the root Vitest projects.

**Consequences**: `pnpm test` fails if an example rots. Examples double as integration tests for the packages they consume. Adding a second example is copy-the-pattern.

---

## 2026-07-25 — nanoflare: modular Miniflare/Wrangler-style dev toolkit

**Context**: We want a modern, ESM-only local dev experience for Workers with a package per core component, eventually growing into a declarative, zero-config resource system.

**Decision**: Added the `@nanoflare` scope (`packages/@nanoflare/*`: `config`, `runtime`, `worker-entry`, `cli`) plus a flat `nanoflare` umbrella package that re-exports the API and owns the `nanoflare` bin. The runtime wraps the `workerd` npm package directly (text-format capnp config in a temp file, readiness via `--control-fd=3`); the CLI bundles with Rolldown in watch mode and hot-reloads by dispose-and-restart; Miniflare's worker-per-component idea is retained as `@nanoflare/worker-*` packages (first: a request-logging entry worker). New catalog entries: `citty@^0.2.2`, `rolldown@^1.2.0`, `workerd@^1.20260721.1`. New workspace glob: `./packages/@nanoflare/*`. `.nanoflare/` (dev-server bundle output) is gitignored.

**Consequences**: `nanoflare dev` gives zero-config local dev (entry auto-detection, ephemeral or fixed ports, request logs) without wrangler/miniflare. nanoflare package sources use relative imports instead of `~/` so sibling Vitest configs can alias `@nanoflare/*` to `src/` and tests run unbuilt; `tsc`/`tsdown` still consume built `dist` ordered by turbo. Per-package details live in each package's `plans/`.

---

## 2026-07-25 — Renamed the `careers-watch` worker to `cf-careers-announcer`

**Context**: `careers-watch` said nothing about whose careers it watches, and "watch" collides with the unrelated `odyssey-watch` worker. The worker is specifically a Cloudflare-careers Discord announcer.

**Decision**: Rename the worker, its directory (`workers/cf-careers-announcer/`), its package (`@workers/cf-careers-announcer`), the root scripts (`build:`/`deploy:`/`versions:cf-careers-announcer`), and the Workflow binding name (`cf-careers-announcer-job-watch`).

**Consequences**: The deployed Worker and Workflow are new resources under the new names — the old `careers-watch` Worker, its Workflow, and its `workers.dev` subdomain must be deleted manually, and the Discord app's Interactions Endpoint URL must be repointed to `https://cf-careers-announcer.<subdomain>.workers.dev/interactions` before the next deploy is useful. The `JOB_STATE` KV namespace is referenced by id, so ignored-role state carries over.

---

## 2026-07-19 — Upgraded `@astrojs/preact` to v6

**Context**: `workers/site` was pinned to `@astrojs/preact@^5.1.5`, below its latest major.

**Decision**: Bumped to `^6.0.1`. It's a low-risk bump: v6 tracks Astro 7 + Vite 8, both already in place in the repo via the `astro` named catalog, and its only dependency changes are internal (`@preact/preset-vite`, `preact-render-to-string`, etc.).

**Consequences**: `pnpm build`, `pnpm test`, and a manual browser check of the `client:load`/`client:only="preact"` islands (`Building`, `Music`, `Confetti`, `Meteors`) all pass — Preact hydration is unaffected.

---

## 2026-07-19 — Upgraded `nanoid` to v6

**Context**: `workers/foundation` was pinned to `nanoid@^5.1.16`, below its latest major.

**Decision**: Bumped to `^6.0.0`. The only breaking change upstream is dropped Node 18/20 support, which the repo's `engines.node: ^24` already exceeds — no API changes.

**Consequences**: `pnpm typecheck`, `pnpm build`, and `pnpm test` for `workers/foundation` all pass unchanged.

---

## 2026-07-19 — Upgraded `typescript` to v7 and retired `tsgo`/`@typescript/native-preview`

**Context**: The `typescript` catalog dep was pinned to `^6.0.3`. The repo was separately running a nightly preview of TypeScript's Go-ported native compiler (`@typescript/native-preview`, the `tsgo` binary) for every workspace's `typecheck` script. TypeScript 7.0 GA'd 2026-07-08 and folds that native compiler into the mainline `typescript` package itself, shipped as `tsc`.

**Decision**: Set the catalog to `^7.0.2`, dropped the now-redundant `@typescript/native-preview` root devDependency, and renamed every `"tsgo --noEmit"` script (and matching doc references in `CLAUDE.md`/`README.md`/`plans/testing.md`) to `"tsc --noEmit"` — `tsc` in v7 _is_ the native compiler now, there's no separate preview package to track.

**Consequences**: `pnpm typecheck`/`test`/`build`/`check` all pass repo-wide on the new version. One known regression, upstream and unfixed as of this writing: `astro check` (`pnpm --filter @workers/site check`, via `@astrojs/language-server`) crashes on TypeScript 7 because TS 7.0 ships no programmatic Language Service API — that's promised for TS 7.1 (tracked in [withastro/roadmap#1321](https://github.com/withastro/roadmap/discussions/1321)). This doesn't affect `astro build`/`astro dev`/`tsc --noEmit`, and `workers/site`'s `check` script isn't wired into the root `pnpm check` or any CI task, so it's a dev-only gap — revisit once TS 7.1 ships its API and `@astrojs/language-server` adopts it.

---

## 2026-07-05 — `/ship` pipeline: skill-driven agent orchestration over a workflow script

**Context**: We wanted a repeatable "dev team" pipeline for feature work: planner → coder → tester → reviewer, each role on its own model and effort tier, looping coder → tester → reviewer until the reviewer approves, with handoff via files in a shared `.pipeline/` folder. Two implementation options: a skill (`.claude/skills/ship/`) whose instructions drive the four custom subagents sequentially via the Agent tool, or a deterministic `.claude/workflows/ship.js` script where the loop is code.

**Decision**: Skill-driven orchestration with four custom subagents in `.claude/agents/` (`ship-planner` fable/max, `ship-coder` sonnet/medium, `ship-tester` opus[1m]/high, `ship-reviewer` sonnet/high, read-only via its tools allowlist). Rationale: interactive steering (the planner can surface blocking questions to the user mid-run), portability across Claude Code surfaces, and consistency with the existing orchestrator-skill precedent (`improve-codebase-architecture`). Loop discipline is enforced by explicit MUST rules in SKILL.md with a 3-round cap. The reviewer stays genuinely read-only: it has no Write/Edit tools, so the orchestrator persists its final message as `.pipeline/REVIEW.md`. Runs happen on the current branch and end uncommitted; the user commits.

**Consequences**: New `.claude/agents/` directory and a gitignored `.pipeline/` handoff convention at the repo root (documented in `structure.md` and `toolchain.md`). The review loop is model-driven rather than deterministic; if the orchestrator proves unreliable at looping, a `.claude/workflows/ship.js` variant can be added later reusing the same agents and `.pipeline/` contract. New agents/skills load at session start, so a running session must be restarted to pick up changes.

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
