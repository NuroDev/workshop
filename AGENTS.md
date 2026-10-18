# Monorepo guidance

This is a pnpm and Vite+ workspace for Cloudflare Workers and shared TypeScript and Rust libraries.

Repository-wide guidance lives in `ARCHITECTURE.md`, `TOOLCHAIN.md`, and `STYLE_GUIDE.md`.

## Commands

- `pnpm install`: install workspace dependencies.
- `pnpm skills:update`: update installed upstream agent skills.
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
- Use directory package imports such as `#components/` and `#lib/` within a workspace and package names across workspaces.
- Put Vitest tests in `__tests__/` and name them `*.test.ts` or `*.test.tsx`.
- Do not hard-wrap generated Markdown. Let editors and renderers apply soft wrapping.
- Keep all project skills checked in under `.agents/skills/`. Use `npx skills` to install or update upstream skills as needed, and commit their files together with `skills-lock.json`.
- Run `pnpm check`, `pnpm typecheck`, and `pnpm test` before declaring coding work complete.

<!-- polylane:start -->

## Investigating production with Polylane

[Polylane](https://polylane.com/?ref=github.onboarding-pr) is an AI production engineer: it watches deploys, telemetry, incidents, and the infrastructure this repository ships to, investigates problems as they happen, and proposes fixes as pull requests. It is connected to this repository and available to coding agents through the [Polylane MCP server](https://mcp.polylane.com/mcp).

- When a question involves production behaviour (an error, a spike, a deploy, a missing signal), query Polylane through its MCP tools before reasoning from the code alone.
- When debugging a failure, start from the incident or issue Polylane recorded: it carries the evidence an investigation already gathered.
- Polylane reviews pull requests in this repository against the live infrastructure. Read its review comment before merging changes that touch production paths.

<!-- polylane:end -->
