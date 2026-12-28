# @nurodev/durable-discord-presence

## 0.1.1

### Patch Changes

- [`bf1ca32`](https://github.com/NuroDev/workshop/commit/bf1ca323ed44af15a6f7e1cf7f0b24fef4801c11) - Import zod in a form that esbuild can tree-shake. A Worker that Wrangler bundles no longer carries every zod locale, unless its own code imports `{ z }` from `zod`.
- Updated dependencies []:
  - @nurodev/workers-utils@0.1.0

## 0.1.0

### Minor Changes

- [#89](https://github.com/NuroDev/workshop/pull/89) [`e48d209`](https://github.com/NuroDev/workshop/commit/e48d209743a2ea03251c19ca4da8e69731a6b883) - First release. A Durable Object that holds a Discord Gateway session and serves the live presence of chosen users, with a Worker that serves the object and a browser client that subscribes to it.

### Patch Changes

- Updated dependencies [[`e48d209`](https://github.com/NuroDev/workshop/commit/e48d209743a2ea03251c19ca4da8e69731a6b883)]:
  - @nurodev/workers-utils@0.1.0
