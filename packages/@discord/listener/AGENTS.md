# Discord listener package

- This package bridges Discord Gateway presence updates to Cloudflare Durable Objects and subscribed WebSockets.
- Use `#/`-prefixed package imports with file extensions, such as `#/schemas/dora.ts`, for intra-package imports and keep tests in `__tests__/` with the source layout mirrored where practical.
- Mock external HTTP with MSW and keep `onUnhandledFrame: 'error'` enabled.
- Do not override the deprecated internal `DoraListener` runtime methods; they are public only for the Durable Object runtime.
- Keep `cloudflare:workers` external in the `pack` block in `vite.config.ts`.
- Run `pnpm --filter @discord/listener build`, `typecheck`, and `test` after changes.
