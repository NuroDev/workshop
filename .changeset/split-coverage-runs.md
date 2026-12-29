---
'@nurodev/workspace': minor
---

Run `task:test:coverage` of every workspace in its own process from `vp.task.workspace.test({ coverage: true })`, so an edit reruns only the workspaces that it affects. Each workspace now writes its own report and must meet the coverage thresholds alone. Every workspace needs a `task:test:coverage` task. The repository tests also skip `coverage` folders.
