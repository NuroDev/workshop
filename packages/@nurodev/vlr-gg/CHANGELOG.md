# @nurodev/vlr-gg

## 0.2.2

### Patch Changes

- [#125](https://github.com/NuroDev/workshop/pull/125) [`3e2b2bb`](https://github.com/NuroDev/workshop/commit/3e2b2bb6bf8ac64b9490447e371208f5f23275b8) - Parse a page with deeply nested elements in time that fits its size. Before, each level of nesting multiplied the work of `parseMatch`, so a page of 19 KB could take 10 seconds. The parsers now skip a list item, such as a map or a player row, that is inside another one of its kind. The pages of the site do not nest them, so their results stay the same.
- Updated dependencies []:
  - @nurodev/workers-utils@0.3.0

## 0.2.1

### Patch Changes

- Updated dependencies [[`21b8c0f`](https://github.com/NuroDev/workshop/commit/21b8c0fbd8b9ab0571fe4a8de15b940df2400e31)]:
  - @nurodev/workers-utils@0.3.0

## 0.2.0

### Minor Changes

- [`c73453f`](https://github.com/NuroDev/workshop/commit/c73453f5b459f5edaa4edb070f509a2d73f5beb5) - Stop retrying a request that can never succeed.
  
  - `@nurodev/workers-utils/fetch` exports `isPermanentHttpError`. It returns `true` for an `HttpError` with a `4xx` status other than `408` or `429`.
  - A hook of `ValorantWorkflowEntrypoint` that returns such an error as its `Err` no longer runs again. The failure goes to `logger` at once, and the tracking goes on. Before, the hook ran five more times, and the match was not polled meanwhile.

### Patch Changes

- Updated dependencies [[`c73453f`](https://github.com/NuroDev/workshop/commit/c73453f5b459f5edaa4edb070f509a2d73f5beb5), [`66ff5c7`](https://github.com/NuroDev/workshop/commit/66ff5c76b7dabebe822c4dd263202409befd557a)]:
  - @nurodev/workers-utils@0.2.0

## 0.1.2

### Patch Changes

- Updated dependencies [[`38628c9`](https://github.com/NuroDev/workshop/commit/38628c97ddebc38ce44561c412020a759b574ed4)]:
  - @nurodev/workers-utils@0.1.1

## 0.1.1

### Patch Changes

- [`11913b9`](https://github.com/NuroDev/workshop/commit/11913b9e6b8ebd801189e9138c069a3dc703364b) - Import the DOM helpers from `domutils`, so a Worker that Wrangler bundles no longer carries an HTML serializer that nothing uses.
- Updated dependencies []:
  - @nurodev/workers-utils@0.1.0

## 0.1.0

### Minor Changes

- [#89](https://github.com/NuroDev/workshop/pull/89) [`3679950`](https://github.com/NuroDev/workshop/commit/3679950ea9df8a01253ffe1920d31738a16f13af) - First release. Parsers and a typed client for the matches and events on VLR.gg, and `ValorantWorkflowEntrypoint`, a Cloudflare Workflow that follows Valorant matches and calls a hook for each thing that happens.

### Patch Changes

- Updated dependencies [[`3f7a03f`](https://github.com/NuroDev/workshop/commit/3f7a03f7245e6a7ce8a22eeec77a9c8808187689)]:
  - @nurodev/workers-utils@0.1.0
