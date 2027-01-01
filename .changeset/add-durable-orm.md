---
'@nurodev/workers-utils': minor
---

Add `DurableORM` at `@nurodev/workers-utils/durable-orm`.

It gives a Durable Object typed SQL from a schema written in code, with no build step. `create`, `query`, `update`, and `delete` return a `Result`, and convert dates, booleans, and JSON to and from their stored form. When the object starts, it adds the tables, columns, and indexes that the storage does not have yet. It never removes anything, and reports a change that it cannot make in `migration`.

`checkMigration` runs the same check in a test against a snapshot file, so a change that an object cannot make fails before a deploy.
