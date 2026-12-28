---
'@nurodev/workspace': minor
---

Add two lint rules for `cloudflare.config.ts`, and turn them on in the Oxlint preset. `cloudflare/require-worker-name` requires a Worker to have the name of its folder. `cloudflare/require-env-example` requires `.env.example` to list exactly the secrets of the Worker. They replace the same two checks in `defineWorkerTests`.
