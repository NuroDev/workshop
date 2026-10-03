# Foundation Worker

- This TanStack Start app provides authentication, account management, profile settings, and GDPR data export on Cloudflare Workers.
- Preserve Vite plugin order: `cloudflare()`, `tanstackStart()`, `react()`, then `tailwindcss()`.
- Import Base UI components through lowercase paths.
- Access Cloudflare bindings through `env` from `cloudflare:workers` inside request handlers, never at module scope.
- Treat the remote `EMAIL` binding as production-impacting because local development can send real email.
- Keep the seven-day R2 export lifecycle configured per environment.
- Run `pnpm --filter @workers/foundation typecheck`, `build`, and `test` after changes.
- Generate and apply schema migrations with the workspace `db:generate` and `db:migrate:*` scripts.

## Cloudflare build watch paths

- Include (repository-relative): `workers/foundation/*`, `packages/@workers/utils/*`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `vite.config.ts`, `tsconfig.json`.
- Exclude: none. Keep these dashboard settings in sync when workspace dependencies change.
