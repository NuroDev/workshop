---
'@nurodev/workspace': minor
---

Add two lint rules for the secrets of a Worker, and turn them on in the Oxlint preset. `cloudflare/require-readme-secrets` requires the `README.md` beside a `cloudflare.config.ts` to name each secret. `cloudflare/require-test-secrets` requires a test that runs a Worker to give each secret a stand-in value, in `miniflare.bindings` of `cloudflareTest` or in `envOverrides` of `createTestServer`.
