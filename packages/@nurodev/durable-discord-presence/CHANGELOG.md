# @nurodev/durable-discord-presence

## 0.2.0

### Minor Changes

- [`87bc041`](https://github.com/NuroDev/workshop/commit/87bc04123229f4ad5b3ba8f73325ddb24ea963c9) - Add the `@nurodev/durable-discord-presence/config` export, with the `env` and `exports` that a `cloudflare.config.ts` needs. With the package as the `entrypoint`, a Worker that serves presence needs no source file. `env` reads `DISCORD_BOT_TOKEN` and `DISCORD_USER_IDS` from secrets. The export needs `cf`, which is now an optional peer dependency.

## 0.1.4

### Patch Changes

- Updated dependencies [[`21b8c0f`](https://github.com/NuroDev/workshop/commit/21b8c0fbd8b9ab0571fe4a8de15b940df2400e31)]:
  - @nurodev/workers-utils@0.3.0

## 0.1.3

### Patch Changes

- Updated dependencies [[`c73453f`](https://github.com/NuroDev/workshop/commit/c73453f5b459f5edaa4edb070f509a2d73f5beb5), [`66ff5c7`](https://github.com/NuroDev/workshop/commit/66ff5c76b7dabebe822c4dd263202409befd557a)]:
  - @nurodev/workers-utils@0.2.0

## 0.1.2

### Patch Changes

- Updated dependencies [[`38628c9`](https://github.com/NuroDev/workshop/commit/38628c97ddebc38ce44561c412020a759b574ed4)]:
  - @nurodev/workers-utils@0.1.1

## 0.1.1

### Patch Changes

- [`f583ef2`](https://github.com/NuroDev/workshop/commit/f583ef26a87ee3e3bd11653ea8aa3b63bfd44f6d) - Import zod in a form that esbuild can tree-shake. A Worker that Wrangler bundles no longer carries every zod locale, unless its own code imports `{ z }` from `zod`.
- Updated dependencies []:
  - @nurodev/workers-utils@0.1.0

## 0.1.0

### Minor Changes

- [#89](https://github.com/NuroDev/workshop/pull/89) [`3f7a03f`](https://github.com/NuroDev/workshop/commit/3f7a03f7245e6a7ce8a22eeec77a9c8808187689) - First release. A Durable Object that holds a Discord Gateway session and serves the live presence of chosen users, with a Worker that serves the object and a browser client that subscribes to it.

### Patch Changes

- Updated dependencies [[`3f7a03f`](https://github.com/NuroDev/workshop/commit/3f7a03f7245e6a7ce8a22eeec77a9c8808187689)]:
  - @nurodev/workers-utils@0.1.0
