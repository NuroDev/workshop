# @workers/vp-remote-cache

This Worker only hosts [`@nurodev/vp-remote-cache`](../../packages/@nurodev/vp-remote-cache/AGENTS.md). Change behaviour there, and only bindings, the registered namespace, and deploy settings here.

Read [`README.md`](./README.md) before you change a binding, a migration, or a deploy setting.

- The tests start the built Worker. Run them with `pnpm test`, which builds it first.
- `migrations` holds only what this deployment adds to the tables of the package. Do not edit a migration that is already applied. Add a new one.
- Never run `cf` against the production database or bucket without asking.
