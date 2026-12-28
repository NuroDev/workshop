---
'@nurodev/vlr-gg': minor
'@nurodev/workers-utils': minor
---

Stop retrying a request that can never succeed.

- `@nurodev/workers-utils/fetch` exports `isPermanentHttpError`. It returns `true` for an `HttpError` with a `4xx` status other than `408` or `429`.
- A hook of `ValorantWorkflowEntrypoint` that returns such an error as its `Err` no longer runs again. The failure goes to `logger` at once, and the tracking goes on. Before, the hook ran five more times, and the match was not polled meanwhile.
