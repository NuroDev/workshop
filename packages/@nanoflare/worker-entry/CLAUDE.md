# CLAUDE.md

`@nanoflare/worker-entry` — the dev-server entry worker, and the first instance of nanoflare's Miniflare-inspired worker-per-component pattern. Inside workerd it sits in front of the user's worker, proxies every request through the `USER` service binding, and logs `METHOD /path status (ms)` lines.

## Entry points

- `@nanoflare/worker-entry` → `src/index.ts` — exports `entryWorkerModule` (name + ES module source string) and `USER_SERVICE_BINDING`.

## Critical rules

- The worker source is a **plain string constant**, deliberately: it gets inlined into the generated workerd config, and a string avoids any build-time bundling of worker code. Keep it dependency-free and small; if it grows, switch to building it with rolldown at package build time (see roadmap).
- `USER_SERVICE_BINDING` (`USER`) must match the binding name the dev server wires up in `@nanoflare/cli`; change them together.
- The log line format is asserted by the CLI's end-to-end test (`GET /path 200 (Nms)`); change both together.
- Real coverage comes from `@nanoflare/cli`'s dev-server tests, which run this worker inside actual workerd. Local tests are shape checks only.

## Commands

| Command          | Description                            |
| ---------------- | -------------------------------------- |
| `pnpm build`     | Build with tsdown (outputs to `dist/`) |
| `pnpm test`      | Run tests once via Vitest              |
| `pnpm typecheck` | Type check via `tsc --noEmit`          |

## Plans

- [api](./plans/api.md) — exports, consumers, usage
- [roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions
- [decisions](./plans/decisions.md) — architectural decisions and rationale
