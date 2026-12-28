# @workers/cf-careers-forwarder

Read [`README.md`](./README.md) before you change the Workflow or the seen list, or start a run.

- Develop against the tests. A local or preview run with a real token posts to the real Discord channel. Ask before you start one.
- An unreadable seen list must fail the run. Reading it as empty announces every role again.
- `discord-api-types` is a type-only import. Add each enum member that the code needs at runtime to `src/lib/discord-enums.ts`.
