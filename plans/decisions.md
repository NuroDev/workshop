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

## 2026-05-02 — Added `pod` worker (AI-employees control surface)

**Context**: New worker (`workers/pod/`) for an alternative to paperclip.ing — one operator manages a hierarchy of AI agents (CEO, CMO, Engineer) on a Railway-style canvas. The technology choices here diverge from the existing workers in three places worth recording so future workers (and the operator) can reuse or consciously deviate from them.

**Decision**:

1. **`@cloudflare/vite-plugin` + plain Vite** rather than TanStack Start (used by `foundation`). No SSR; the SPA is bundled and served via the assets binding. Simpler build pipeline, smaller dependency surface, fine for an authenticated single-operator tool that doesn't need OG images or marketing pages.
2. **Cloudflare `agents` SDK** (not raw `DurableObject`) for per-agent state. Built-in state sync, scheduling, `@callable` RPC, hibernation, and WebSocket via `useAgent` — eliminates ~300 lines of DO boilerplate per agent class.
3. **`@cloudflare/kumo`** as the component library, with Base UI + custom Tailwind only as fallback. First-party Cloudflare lib, accessible by default. Uses `@phosphor-icons/react` for icons (overrides the workshop default of Lucide _only for `pod`_).
4. **`@xyflow/react`** for the canvas surface. Custom node and edge types render the org chart and animated inter-agent calls.
5. **AI Gateway with multi-provider** (Anthropic + Workers AI) for LLM calls. Per-call cost tracking goes through `audit_log` rather than relying on the gateway dashboard alone, so the budget gate has authoritative numbers locally.
6. **Hybrid DO + Workflow split**: each agent is a `Agent<Env, State>` DO (identity, conversation history, real-time state); each ticket execution spawns a `TaskWorkflow` (durable, resumable, observable). The DO holds _what the agent is_; the Workflow holds _what it's doing right now_.
7. **DO Facets and Dynamic Workflows are explicitly deferred** — see `workers/pod/plans/decisions.md` and `roadmap.md` for the v2 paths.

**Consequences**: Future React-on-Workers projects in the workshop should default to this stack (Vite + Cloudflare plugin + Kumo + xyflow where a graph fits) unless there's a concrete reason to follow `foundation`'s TanStack Start path. Adds catalog deps to root `package.json` (`agents`, `@cloudflare/kumo`, `@xyflow/react`, `@phosphor-icons/react`, `@anthropic-ai/sdk`, `@tanstack/react-router`, `@tanstack/router-plugin`). New top-level deploy script: `bun run deploy:pod`.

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
