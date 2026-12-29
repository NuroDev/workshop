# @nurodev/synology-registry

Read [`README.md`](./README.md) before you change a package type, the catalog, or how a digest is cached. It explains what DSM expects.

- The output of `src/lib/tar.ts` is a contract. A change to its bytes changes every `.spk` that a consumer builds, so also follow [`workers/synology-registry/AGENTS.md`](../../../workers/synology-registry/AGENTS.md).
- One failed package fails the whole catalog on purpose, because DSM reads a missing entry as a removed package.
