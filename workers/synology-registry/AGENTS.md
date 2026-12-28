# @workers/synology-registry

The registry itself is [`@nurodev/synology-registry`](../../packages/@nurodev/synology-registry/AGENTS.md). This Worker only holds the packages that it offers.

Read [`README.md`](./README.md) before you add or change a package.

- When the bytes around the Rex archive change, raise `PACKAGE_REVISION` in `src/packages/rex/index.ts`, then update the link that `rex.test.ts` pins. DSM installs an update only when the version rises.
