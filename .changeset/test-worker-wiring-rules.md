---
'@nurodev/workspace': minor
---

Add two lint rules for a `vite.config.ts` that calls `cloudflareTest`, and turn them on in the Oxlint preset. `test/require-exported-test-class` requires the `main` file to export each Durable Object and Workflow class that the config binds. `test/require-binding-types` requires the bindings under `miniflare` and the names on `Cloudflare.Env` in `__tests__/env.d.ts` to be the same.
