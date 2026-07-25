# CLAUDE.md

`@nanoflare/runtime` — wraps the `workerd` npm package. Resolves the platform binary, generates workerd's text-format Cap'n Proto config, and manages the process lifecycle (spawn, readiness via control pipe, dispose). Every failure mode is a `better-result` `TaggedError`.

## Entry points

- `@nanoflare/runtime` → `src/index.ts` — exports `WorkerdRuntime`, `generateWorkerdConfig`, `escapeCapnpText`, `resolveWorkerd`, `defaultCompatibilityDate`, `HTTP_SOCKET_NAME`, the four error classes, and their types.

## Critical rules

- `WorkerdRuntime` is **single-shot**: hot reload is dispose-and-restart, never in-place mutation. Every start reports readiness or a tagged error through one code path.
- Readiness comes from workerd's `--control-fd=3` pipe (newline-delimited JSON `{"event":"listen","socket":...,"port":...}`), never from polling. Port `0` in the socket address is how ephemeral ports work; the real port arrives in the listen event.
- Config is **text-format capnp written to a temp file**, not binary over stdin (workerd rejects text on stdin; see decisions). Module code is inlined as escaped strings via `escapeCapnpText`, not `embed`, so there is no path coupling.
- `escapeCapnpText` must escape `\`, `"`, and all control chars; multi-byte UTF-8 passes through raw. Bugs here become workerd syntax errors in user code, covered by the end-to-end escaping test.
- `resolveWorkerd` goes through `createRequire` because the `workerd` package is CJS with the binary path as `default`; do not convert to a static ESM import.
- Dispose uses SIGKILL (as Miniflare does); workerd has no graceful shutdown worth waiting for in local dev.
- `--experimental` is always passed (required for compatibility flags without a default-on date).
- Source files use relative imports (not `~/`) so sibling packages can alias this package to `src/index.ts` in Vitest. Tests still use `~/`.
- Tests spawn real workerd binaries; keep them on ephemeral ports (`localhost:0`) so parallel runs never collide.

## Commands

| Command          | Description                                     |
| ---------------- | ----------------------------------------------- |
| `pnpm build`     | Build with tsdown (outputs to `dist/`)          |
| `pnpm test`      | Run tests once via Vitest (spawns real workerd) |
| `pnpm typecheck` | Type check via `tsc --noEmit`                   |

## Plans

- [api](./plans/api.md) — exports, consumers, usage
- [roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions
- [decisions](./plans/decisions.md) — architectural decisions and rationale
