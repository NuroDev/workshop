# CLAUDE.md

`@discord/listener` — shared library that bridges the Discord Gateway WebSocket API with Cloudflare Durable Objects. Listens to presence updates for specific users, normalizes them into a "Dora" shape, persists in DO storage, and broadcasts to subscribed client WebSockets.

## Commands

| Command                 | Description              |
| ----------------------- | ------------------------ |
| `bun run build`         | Build with tsdown        |
| `bun run dev`           | Build in watch mode      |
| `bun run test`          | Run tests with Vitest    |
| `bun run test:coverage` | Run tests with coverage  |
| `bun run typecheck`     | TypeScript type checking |

Run a single test file: `bunx vitest run __tests__/foo.test.ts`.

## Critical rules

- `~/` maps to `./src/` — use it for intra-package imports (configured in both `tsconfig.json` and `vitest.config.ts`).
- Tests live in `__tests__/**/*.test.ts` mirroring the `src/` layout.
- External HTTP is mocked with MSW. Handlers go in `__tests__/mocks/server.ts`; setup in `__tests__/setup.ts` enforces `onUnhandledRequest: 'error'`.
- Do not override the `@deprecated`-marked internal methods on `DoraListener` (`onStartup`, `onDispatch`, `fetch`, `webSocketMessage`, `webSocketClose`, `webSocketError`) — they are public only because the DO runtime needs them.
- The package is `private: true`; `cloudflare:workers` is `neverBundle` in `tsdown.config.ts`.

## Plans

- [api](./plans/api.md) — what it does, exports, consumers, usage, build output
- [roadmap](./plans/roadmap.md) — now / next / later / open questions
- [decisions](./plans/decisions.md) — architecture choices and why
