# @nurodev/synology-registry

## 0.2.3

### Patch Changes

- Updated dependencies [[`21b8c0f`](https://github.com/NuroDev/workshop/commit/21b8c0fbd8b9ab0571fe4a8de15b940df2400e31)]:
  - @nurodev/workers-utils@0.3.0

## 0.2.2

### Patch Changes

- Updated dependencies [[`c73453f`](https://github.com/NuroDev/workshop/commit/c73453f5b459f5edaa4edb070f509a2d73f5beb5), [`66ff5c7`](https://github.com/NuroDev/workshop/commit/66ff5c76b7dabebe822c4dd263202409befd557a)]:
  - @nurodev/workers-utils@0.2.0

## 0.2.1

### Patch Changes

- Updated dependencies [[`38628c9`](https://github.com/NuroDev/workshop/commit/38628c97ddebc38ce44561c412020a759b574ed4)]:
  - @nurodev/workers-utils@0.1.1

## 0.2.0

### Minor Changes

- [`976aa86`](https://github.com/NuroDev/workshop/commit/976aa86f74bddd62651a4166e56b6d91d72bde2c) - Stop configuring LogTape on import, which replaced the logging config of the Worker. The registry now logs nothing until the Worker configures LogTape for the `synology-registry` category, as the README shows.

### Patch Changes

- [`f583ef2`](https://github.com/NuroDev/workshop/commit/f583ef26a87ee3e3bd11653ea8aa3b63bfd44f6d) - Import zod in a form that esbuild can tree-shake. A Worker that Wrangler bundles no longer carries every zod locale, unless its own code imports `{ z }` from `zod`.
- Updated dependencies []:
  - @nurodev/workers-utils@0.1.0

## 0.1.0

### Minor Changes

- [#89](https://github.com/NuroDev/workshop/pull/89) [`3f7a03f`](https://github.com/NuroDev/workshop/commit/3f7a03f7245e6a7ce8a22eeec77a9c8808187689) - First release. `createRegistry` builds a Cloudflare Worker that serves a package source for Synology Package Center, so DSM installs and updates the packages you list.

### Patch Changes

- Updated dependencies [[`3f7a03f`](https://github.com/NuroDev/workshop/commit/3f7a03f7245e6a7ce8a22eeec77a9c8808187689)]:
  - @nurodev/workers-utils@0.1.0
