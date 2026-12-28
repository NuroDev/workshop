---
'@nurodev/workers-utils': patch
---

Return a `ParseError` from `safeFetch` when the `schema` throws or rejects. Before, `safeFetch` rejected, although it promises to always return a `Result`.
