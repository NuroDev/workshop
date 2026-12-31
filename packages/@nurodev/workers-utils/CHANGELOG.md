# @nurodev/workers-utils

## 0.3.0

### Minor Changes

- [#114](https://github.com/NuroDev/workshop/pull/114) [`21b8c0f`](https://github.com/NuroDev/workshop/commit/21b8c0fbd8b9ab0571fe4a8de15b940df2400e31) - Add `postEmbed` at `@nurodev/workers-utils/discord`.
  
  It posts one embed to a Discord webhook and returns a `Result`. A failure is a `DiscordPostError`, which leaves out the webhook URL and says in `isPermanent` whether a retry can help.

## 0.2.0

### Minor Changes

- [`c73453f`](https://github.com/NuroDev/workshop/commit/c73453f5b459f5edaa4edb070f509a2d73f5beb5) - Stop retrying a request that can never succeed.
  
  - `@nurodev/workers-utils/fetch` exports `isPermanentHttpError`. It returns `true` for an `HttpError` with a `4xx` status other than `408` or `429`.
  - A hook of `ValorantWorkflowEntrypoint` that returns such an error as its `Err` no longer runs again. The failure goes to `logger` at once, and the tracking goes on. Before, the hook ran five more times, and the match was not polled meanwhile.

- [`66ff5c7`](https://github.com/NuroDev/workshop/commit/66ff5c76b7dabebe822c4dd263202409befd557a) - Make `QueueController` wait longer before each retry of a message. The first retry still comes after 30 seconds. Each later one waits twice as long as the one before, up to 15 minutes. Before, every retry came after 30 seconds, so a queue used up its retries during a short outage. To cover a longer outage, raise `max_retries` on the consumer of the queue.

## 0.1.1

### Patch Changes

- [`38628c9`](https://github.com/NuroDev/workshop/commit/38628c97ddebc38ce44561c412020a759b574ed4) - Return a `ParseError` from `safeFetch` when the `schema` throws or rejects. Before, `safeFetch` rejected, although it promises to always return a `Result`.

## 0.1.0

### Minor Changes

- [#89](https://github.com/NuroDev/workshop/pull/89) [`3f7a03f`](https://github.com/NuroDev/workshop/commit/3f7a03f7245e6a7ce8a22eeec77a9c8808187689) - First release. Utilities for Cloudflare Workers: `fetch` and `JSON.parse` wrappers that return a `Result`, a typed LogTape logger, an ID factory, and typed controllers for Queues and Cron Triggers.
