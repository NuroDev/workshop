---
'@nurodev/workspace': minor
---

Add the `result/no-promise-catch` lint rule, and turn it on in the Oxlint preset. It reports a callback that handles a rejection, in `promise.catch()` or as the second argument of `promise.then()`. Also make `result/no-unwrap` check a file that imports `@nurodev/workers-utils/fetch` or `@nurodev/workers-utils/json`.
