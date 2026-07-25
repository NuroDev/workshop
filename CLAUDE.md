# CLAUDE.md

pnpm + Turborepo monorepo for Cloudflare Workers and shared TypeScript/Rust libraries.

## Quick reference

All scripts run via `pnpm <script>` from the repo root.

| Command                | Description                                                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `pnpm build`           | Build all packages via Turborepo                                                                                           |
| `pnpm cf-typegen`      | Generate Cloudflare Worker type definitions                                                                                |
| `pnpm check`           | Format check (oxfmt) + lint (oxlint)                                                                                       |
| `pnpm dev`             | Run dev servers for all packages                                                                                           |
| `pnpm format`          | Auto-format with oxfmt                                                                                                     |
| `pnpm lint`            | Auto-fix lint issues with oxlint                                                                                           |
| `pnpm test`            | Run tests via Vitest                                                                                                       |
| `pnpm typecheck`       | TypeScript type checking across all packages                                                                               |
| `pnpm deploy:<worker>` | Deploy a specific worker (`cf-careers-announcer`, `foundation`, `ios-app-landing`, `odyssey-watch` `pds`, `site`, `valor`) |

Each worker and package has its own `CLAUDE.md` — read that first when working inside one.

## Plans

Detailed planning and convention docs live in [`plans/`](./plans/):

- [Structure](./plans/structure.md) — monorepo layout, workspaces, where things live
- [Style guide](./plans/style-guide.md) — coding conventions, naming, preferred libraries
- [Toolchain](./plans/toolchain.md) — pnpm, Turborepo, TypeScript, Vitest, oxfmt/oxlint, wrangler, tsdown
- [Decisions](./plans/decisions.md) — workshop-wide ADR log

Per-workspace `plans/` directories follow the same convention — see [`plans/structure.md`](./plans/structure.md#plans-convention) for the file set.

## Keeping plans up to date

`plans/` is the source of truth for architecture, conventions, roadmap, and decisions — treat it as part of the code, not optional documentation.

Whenever you make a change in this repo, update the relevant `plans/*.md` file(s) **in the same change**:

- **Architecture / behaviour change** in a worker → update that worker's `plans/architecture.md`
- **Public API change** in a package → update that package's `plans/api.md`
- **Test strategy / fixtures change** in a worker → update that worker's `plans/testing.md`
- **New tool, dependency, or pipeline change** at the repo root → update `plans/toolchain.md`
- **New convention or naming rule** → update `plans/style-guide.md` or `plans/structure.md`
- **Non-obvious decision** (a tradeoff, a chosen-A-over-B, a workaround) → append a new dated entry to the appropriate `decisions.md` (workspace-level if local, root-level if cross-cutting)
- **Planned work, deferred fixes, or open questions** discovered → add to the appropriate `roadmap.md`

If a change makes a `plans/` statement wrong, fix the doc — don't leave stale guidance behind. If it adds something not yet captured, capture it. Each `CLAUDE.md` is just an index; the detail must stay accurate in `plans/`.
