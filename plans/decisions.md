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

## 2026-05-13 — Pin `engines.node` to `^24` to satisfy tsdown 0.22's TS config loader

**Context**: `tsdown@0.22.0` (2026-05-07) dropped its bundled `unrun` config loader in favour of relying on the host runtime's native TypeScript support. Cloudflare Workers Builds was provisioning Node 22.16.0, which only supports type stripping behind `--experimental-strip-types`. tsdown's `auto` loader detected the missing native TS support, tried to fall back to `unrun`, and failed (since it's now an optional peer dep that nothing installs). Every package with a `tsdown.config.ts` started failing to build with `Failed to import module "unrun"` — taking down all worker deployments.

**Decision**: Pin `engines.node` in the root `package.json` to `^24`. Node 24 is the current Active LTS and enables native TS stripping by default (landed unflagged in 23.6), so tsdown can load TS configs without needing `unrun` or `tsx`. Cloudflare Workers Builds reads `engines.node` and provisions a matching Node version. Considered the alternative of adding `unrun: catalog:` as a devDep alongside every `tsdown` usage and rejected it — pinning the build environment is one change instead of N, and matches the direction the wider Node ecosystem is moving (native TS on by default).

**Consequences**: All build environments (CI, contributor laptops) must run Node 24+. Bun is unaffected — local dev via `bun run` doesn't go through Node. If a future tsdown release re-bundles a loader or if Node's TS support regresses, revisit. New packages with TS tsdown configs need no extra dep — documented in `plans/toolchain.md`.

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
