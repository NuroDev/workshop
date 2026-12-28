---
'@nurodev/durable-discord-presence': patch
'@nurodev/synology-registry': patch
---

Import zod in a form that esbuild can tree-shake. A Worker that Wrangler bundles no longer carries every zod locale, unless its own code imports `{ z }` from `zod`.
