---
'@nurodev/workspace': patch
---

Stop the `astro`, `build`, `pack`, `typecheck`, `typegen` and `workspace.knip` tasks from missing their cache on a fresh checkout. They no longer track the caches that tools keep for themselves, such as `tsconfig.tsbuildinfo`, `node_modules/.astro`, `node_modules/.mf` and the root `node_modules/.cache`. `astro` and `typecheck` also ignore `dist`, `typecheck` ignores `.cloudflare/output` and `.cloudflare/state`, and `workspace.knip` ignores `.astro` and `.cloudflare`.
