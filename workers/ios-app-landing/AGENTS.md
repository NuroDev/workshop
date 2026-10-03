# iOS app landing Worker

- Keep this Astro site framework-light and prefer plain `.astro` components; use Preact only when interaction requires it.
- Preserve the direct `@astrojs/cloudflare/entrypoints/server` entrypoint unless Worker handlers or Durable Objects require a `src/worker.ts` shim.
- Run tests in Node rather than the Cloudflare Workers pool.
- Use semantic color tokens so system-driven dark mode continues to work.
- Replace the bundled non-commercial phone mockup before any commercial deployment and regenerate its mask when the image changes.
- Run `pnpm --filter @workers/ios-app-landing typecheck`, `build`, and `test` after changes.

## Cloudflare build watch paths

- Include (repository-relative): `workers/ios-app-landing/*`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `vite.config.ts`, `tsconfig.json`.
- Exclude: none. Keep these dashboard settings in sync when workspace dependencies change.
