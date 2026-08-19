# Decisions

## 2026-08-18 - Compile Zod schemas during Vite builds

**Context**: Foundation validates request, route, action, and form data with
Zod. Runtime interpretation adds validation overhead on latency-sensitive
Cloudflare Worker paths.
**Decision**: Run `zod-compiler` in automatic mode through its Vite plugin.
Keep the plugin after the existing Cloudflare, TanStack Start, React, SVGR, and
Tailwind plugins so their load-bearing relative order is unchanged.
**Consequences**: Vite builds and Vitest runs compile supported schemas ahead
of time without source changes. Unsupported schema features retain Zod's
runtime behaviour. Schema modules may execute during build-time discovery, so
new modules with side effects must be reviewed before exporting Zod schemas.

## 2026-05-01 — Adopted plans/ structure

**Context**: Per the workshop-wide convention adopted on 2026-05-01.
**Decision**: This worker uses the standard worker plans set (architecture /
roadmap / testing / decisions).
**Consequences**: CLAUDE.md is now an index; detail lives here.

## Pre-2026-05-01 — TanStack Start (not Vinxi) on Cloudflare via Vite plugin

**Context**: Foundation needed an SSR React framework on Workers. The earlier
TanStack Start build relied on Vinxi; the project switched to the Vite-native
`@tanstack/react-start` once `@cloudflare/vite-plugin` could host it.
**Decision**: Use `@tanstack/react-start` with Vite 8 and
`@cloudflare/vite-plugin`. Plugin order is critical:
`cloudflare()` → `tanstackStart()` → `react()` → `tailwindcss()`.
**Consequences**: Server functions go through `createServerFn` with
`.validator()` (not `.validator()`). Some `#tanstack-*` virtual entries
need manual aliases in `vitest.config.ts` until upstream resolves them.

## Pre-2026-05-01 — Per-request Better Auth instance

**Context**: Better Auth needs access to bindings (`env.DB`, secrets) which
are only valid inside a request scope on Workers.
**Decision**: `getAuth()` in `src/lib/auth/server.ts` constructs the Better
Auth instance per-request rather than at module load.
**Consequences**: No global auth singleton; every server function or route
handler that needs auth calls `getAuth()`. Avoids dereferencing `env` outside
of request handling.

## Pre-2026-05-01 — Cloudflare Email Service binding for transactional mail

**Context**: Foundation sends verification, password-reset, change-email, and
data-export-ready emails.
**Decision**: Use the `send_email` binding (`EMAIL`) declared in
`wrangler.jsonc`, render React Email templates from `src/emails/` via
`@react-email/render`, and route Better Auth's email hooks through
`src/lib/email.ts`. Sender is `noreply@mail.nuro.dev`.
**Consequences**: Sending domain must be onboarded in the Cloudflare dashboard
(SPF/DKIM/DMARC) before deploy. The binding uses `remote: true`, so
`wrangler dev` sends real email once the domain is set up — beware in local
testing.

## Pre-2026-05-01 — Async data export via Cloudflare Workflows + R2

**Context**: GDPR data export bundles potentially-large user data and must
survive worker request limits.
**Decision**: Run the export in a `DataExportWorkflow` Cloudflare Workflow.
The workflow zips data with `fflate`, uploads to
`exports/{userId}/{exportId}.zip` in `BLOB_ASSETS`, signs a download token
with `BETTER_AUTH_SECRET`, and emails the user a tokenised download link.
**Consequences**: Export zips must expire after 7 days for GDPR
data-minimisation. Configure once per environment via the dashboard or
`wrangler r2 bucket lifecycle add foundation-assets --id expire-exports
--prefix exports/ --expire-days 7`. The app does not sweep these objects.

## Pre-2026-05-01 — Class-based dark mode with FOUC-prevention script

**Context**: Theme preference (dark/light/accent) must be applied before
first paint to avoid a flash of unstyled content.
**Decision**: Tailwind class-based dark mode toggled on `<html>`. An inline
`<script>` in `__root.tsx` reads the cookie/D1 preference and sets the class
synchronously. Preference is stored both in the `user_settings` D1 table and
mirrored into a cookie.
**Consequences**: Two writes on theme change (DB + cookie). The inline script
must stay synchronous and pre-hydration.

## Pre-2026-05-01 — Base UI lowercase imports

**Context**: Base UI ships both PascalCase and lowercase entry points; mixing
them inflates bundles and breaks tree-shaking expectations.
**Decision**: Always import from lowercase paths, e.g.
`@base-ui/react/button`, never `@base-ui/react/Button`.
**Consequences**: Code reviews should reject PascalCase Base UI imports.
