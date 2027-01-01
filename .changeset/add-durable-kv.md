---
'@nurodev/workers-utils': minor
---

Add `DurableKV` at `@nurodev/workers-utils/durable-kv`.

It gives a Durable Object typed access to its synchronous key-value storage, `ctx.storage.kv`. You declare each key, or a family of keys that share a prefix, with a schema. `get`, `put`, `delete`, and `list` return a `Result`, and every read is validated. A key that overlaps another entry does not compile.
