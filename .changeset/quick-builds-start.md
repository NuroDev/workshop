---
'@nurodev/workspace': minor
---

Stop `vp.task.build` and `vp.task.astro('build')` from building the workspace dependencies first, because the `exports` that `vp.pack` writes point at source. If a dependency exports built files, pass its `task:build` in `dependsOn`. `vp.task.workspace.test` also builds up to 10 Workers at once.
