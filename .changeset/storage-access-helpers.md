---
'@nurodev/workspace': minor
---

Make the `cloudflare/durable-objects/no-io-between-read-and-write` and `cloudflare/durable-objects/no-await-between-writes` lint rules check more ways to read and write storage. They now see calls on `storage.kv`. In a file that imports `@nurodev/workers-utils/durable-kv` or `@nurodev/workers-utils/durable-orm`, they also see the operations of a `DurableKV` or a `DurableORM`.
