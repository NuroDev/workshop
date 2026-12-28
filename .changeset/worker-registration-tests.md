---
'@nurodev/workspace': minor
---

Check in `defineWorkerTests` that each Worker has a `README.md`, its `build:<name>`, `deploy:<name>`, and `preview:<name>` scripts in the root `package.json`, and an entry in the `worker` matrix of `.github/workflows/ci.yml`. A script or an entry that names no Worker fails too.
