---
'@nurodev/workers-utils': minor
---

Add `DurableKV` at `@nurodev/workers-utils/durable-kv`.

It gives a Durable Object typed access to its synchronous key-value storage, `ctx.storage.kv`. You declare each key, or a family of keys that share a prefix, with a schema. `get` and `list` validate each value that they read, and return an `Err` for one that fails its schema. A storage call that fails throws, as it does on `ctx.storage.kv`. A key that overlaps another entry does not compile.
