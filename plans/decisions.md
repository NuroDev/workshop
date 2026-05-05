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
