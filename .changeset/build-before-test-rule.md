---
'@nurodev/workspace': minor
---

Add the `vite-plus/require-build-before-test` lint rule, and turn it on in the Oxlint preset. In a workspace that uses `@cloudflare/test-server`, it requires each `vp.task.test()` to depend on `task:build`, because the tests start the built Worker. Set its `buildTask` option when the build task has another name.
