# Auth Worker

- This is a spike: an OpenID Connect provider on Better Auth's `oauth-provider`, `passkey`, and `jwt` plugins with D1. It has no Cloudflare resources; the D1 IDs in `cloudflare.config.ts` are placeholders.
- Build Better Auth through `createAuth(env)` in `src/lib/auth.ts`. Never create it at module scope, because bindings exist only inside a request.
- Keep `authOptions()` the single source of the Better Auth config. `auth.config.ts` reuses it so the CLI generates the schema the Worker runs.
- After changing plugins or their options, run `pnpm --filter @workers/auth db:generate` and commit the new SQL in `migrations/`. Apply it locally with `db:migrate:local`.
- The test-only sign-in (`src/lib/test-sign-in.ts`) must stay unreachable in production: `cloudflare.config.ts` declares `AUTH_TEST_SIGN_IN` only in `development` mode, and `isTestSignInEnabled` also requires a loopback or `*.localhost` issuer. Keep `__tests__/test-sign-in.test.ts` covering both.
- Sign ID tokens with RS256, accept S256 PKCE only, and match redirect URIs exactly. Do not widen these to pass a test.
- Run `pnpm --filter @workers/auth typecheck` and `test` after changes.

## Cloudflare build watch paths

- Include (repository-relative): `workers/auth/*`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `vite.config.ts`, `tsconfig.json`.
- Exclude: none. No Workers Builds trigger exists for this Worker yet.
