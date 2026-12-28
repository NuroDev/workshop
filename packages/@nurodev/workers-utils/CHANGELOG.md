# @nurodev/workers-utils

## 0.1.1

### Patch Changes

- [`38628c9`](https://github.com/NuroDev/workshop/commit/38628c97ddebc38ce44561c412020a759b574ed4) - Return a `ParseError` from `safeFetch` when the `schema` throws or rejects. Before, `safeFetch` rejected, although it promises to always return a `Result`.

## 0.1.0

### Minor Changes

- [#89](https://github.com/NuroDev/workshop/pull/89) [`3f7a03f`](https://github.com/NuroDev/workshop/commit/3f7a03f7245e6a7ce8a22eeec77a9c8808187689) - First release. Utilities for Cloudflare Workers: `fetch` and `JSON.parse` wrappers that return a `Result`, a typed LogTape logger, an ID factory, and typed controllers for Queues and Cron Triggers.
