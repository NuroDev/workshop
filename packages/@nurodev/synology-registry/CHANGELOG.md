# @nurodev/synology-registry

## 0.2.0

### Minor Changes

- [`50380f2`](https://github.com/NuroDev/workshop/commit/50380f22d50bf43e761f05766f92f97c9c4d67ef) - Stop configuring LogTape on import, which replaced the logging config of the Worker. The registry now logs nothing until the Worker configures LogTape for the `synology-registry` category, as the README shows.

### Patch Changes

- [`bf1ca32`](https://github.com/NuroDev/workshop/commit/bf1ca323ed44af15a6f7e1cf7f0b24fef4801c11) - Import zod in a form that esbuild can tree-shake. A Worker that Wrangler bundles no longer carries every zod locale, unless its own code imports `{ z }` from `zod`.
- Updated dependencies []:
  - @nurodev/workers-utils@0.1.0

## 0.1.0

### Minor Changes

- [#89](https://github.com/NuroDev/workshop/pull/89) [`e48d209`](https://github.com/NuroDev/workshop/commit/e48d209743a2ea03251c19ca4da8e69731a6b883) - First release. `createRegistry` builds a Cloudflare Worker that serves a package source for Synology Package Center, so DSM installs and updates the packages you list.

### Patch Changes

- Updated dependencies [[`e48d209`](https://github.com/NuroDev/workshop/commit/e48d209743a2ea03251c19ca4da8e69731a6b883)]:
  - @nurodev/workers-utils@0.1.0
