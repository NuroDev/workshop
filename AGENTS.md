# Monorepo guidance

This is a pnpm and Turborepo workspace for Cloudflare Workers and shared TypeScript and Rust libraries.

Repository-wide guidance lives in `ARCHITECTURE.md`, `TOOLCHAIN.md`, and `STYLE_GUIDE.md`.

## Commands

- `pnpm install`: install workspace dependencies.
- `pnpm build`: build every workspace in dependency order.
- `pnpm check`: check formatting and linting.
- `pnpm typecheck`: type-check every workspace.
- `pnpm test`: run JavaScript tests.
- `pnpm test:rust`: run Rust tests.
- `pnpm dev`: start persistent workspace development tasks.
- `pnpm cf-typegen`: refresh generated Cloudflare binding types.

## Rules

- Use Ponytail for coding tasks. Prefer existing code, platform features, and the smallest correct change.
- Run commands from the repository root unless a workspace's `AGENTS.md` says otherwise.
- Add JavaScript dependencies to the root pnpm catalog, then reference them with `catalog:` from workspaces.
- Keep TypeScript strict. Do not use `any` or hardcode secrets.
- Put Vitest tests in `__tests__/` and name them `*.test.ts` or `*.test.tsx`.
- Do not hard-wrap generated Markdown. Let editors and renderers apply soft wrapping.
- Keep repository-local skills, plugins, and marketplace metadata under `.agents/`.
- Run `pnpm check`, `pnpm typecheck`, and `pnpm test` before declaring coding work complete.
