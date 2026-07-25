# CLAUDE.md

`@nanoflare/cli` — the `nanoflare` CLI (citty) and the dev server it drives. `nanoflare dev` bundles the worker entry with Rolldown in watch mode and serves it with workerd via `@nanoflare/runtime`, restarting the runtime on every rebuild.

## Entry points

- `@nanoflare/cli` → `src/index.ts` — exports the citty `main` command, `run`, `startDevServer` (+ `DevServer*` types, `BundleError`), and `resolveEntry` / `EntryNotFoundError`.
- `bin/nanoflare.mjs` — executable shim importing `run` from `dist/`.

## Critical rules

- `startDevServer` composes **two workerd services**: `nanoflare:entry` (the `@nanoflare/worker-entry` logger, bound via `USER`) fronting `user:<name>` (the bundled user worker). The socket points at the entry service; keep the naming prefixes so user names can never collide with internal services.
- Restarts are serialized through a promise queue with a generation counter; only the newest bundle wins. **Never restart when the bundle content is unchanged** (`lastServedCode` check): Rolldown's watcher double-builds initially, and a no-op restart kills in-flight requests (this was a real ECONNRESET bug).
- The first build resolves `startDevServer`'s `Result` exactly once via `settle`; later failures surface as `bundle-error` / `runtime-error` events while the watcher keeps running.
- Everything observable is a `DevServerEvent` through `onEvent`; the console logger is just the default handler. Tests rely on this seam, don't print directly from the dev server.
- Bundling: `platform: 'neutral'`, `cloudflare:*` and `node:*` external, conditions `workerd, worker, browser, import, default`, `codeSplitting: false` (the runtime inlines exactly one user module).
- With `port: 0`, the ephemeral port is pinned after the first start so the URL is stable across reloads.
- Source files use relative imports (not `~/`); the Vitest config aliases sibling `@nanoflare/*` packages to their `src/index.ts` so tests run unbuilt. Tests still use `~/`.
- Tests spawn real workerd + Rolldown watchers; always use ephemeral ports and temp dirs.

## Commands

| Command          | Description                                      |
| ---------------- | ------------------------------------------------ |
| `pnpm build`     | Build with tsdown (outputs to `dist/`)           |
| `pnpm test`      | Run tests once via Vitest (real workerd e2e)     |
| `pnpm typecheck` | Type check via `tsc --noEmit` (build deps first) |

Run the CLI directly: `node bin/nanoflare.mjs dev` from a worker project directory.

## Plans

- [api](./plans/api.md) — exports, consumers, usage
- [roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions
- [decisions](./plans/decisions.md) — architectural decisions and rationale
