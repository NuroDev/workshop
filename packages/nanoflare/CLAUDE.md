# CLAUDE.md

`nanoflare` — the umbrella package: a modern, modular Miniflare/Wrangler-style local dev toolkit for Cloudflare Workers. Re-exports the public API of `@nanoflare/config`, `@nanoflare/runtime`, and `@nanoflare/cli`, and ships the `nanoflare` bin.

Architecture lives in the component packages:

| Package                   | Role                                                        |
| ------------------------- | ----------------------------------------------------------- |
| `@nanoflare/config`       | Zod config schema (single source of truth)                  |
| `@nanoflare/runtime`      | workerd wrapper: binary resolution, capnp config, lifecycle |
| `@nanoflare/worker-entry` | In-runtime entry worker (request logging proxy)             |
| `@nanoflare/cli`          | `nanoflare dev`: Rolldown watch + runtime restarts          |

## Entry points

- `nanoflare` → `src/index.ts` — pure re-exports; add new public API in the owning package first, then re-export here.
- `bin/nanoflare.mjs` — shim calling `run` from `@nanoflare/cli`.

## Critical rules

- No logic in this package, ever; it is composition only.
- `@nanoflare/worker-entry` is intentionally **not** re-exported; it is an internal building block of the dev server.
- The only test is `__tests__/exports.test.ts`, a smoke test of the re-export surface. When adding or renaming a re-export, update its export lists in the same change.

## Commands

| Command          | Description                            |
| ---------------- | -------------------------------------- |
| `pnpm build`     | Build with tsdown (outputs to `dist/`) |
| `pnpm test`      | Export-surface smoke test via Vitest   |
| `pnpm typecheck` | Type check via `tsc --noEmit`          |

Try it: `pnpm dev` in [`examples/hello-worker`](../../examples/hello-worker/) (zero-config `nanoflare dev`).

## Plans

- [api](./plans/api.md) — exports, consumers, usage
- [roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions
- [decisions](./plans/decisions.md) — architectural decisions and rationale
