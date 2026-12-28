# @workers/valor

The matches, polling, and retries come from [`@nurodev/vlr-gg`](../../packages/@nurodev/vlr-gg/AGENTS.md). This Worker only decides what goes to Discord.

Read [`README.md`](./README.md) before you change a hook, a message, or a thread.

- Develop against the tests. A local run posts to the real forum and pings `@here`. Ask before you start one.
- A match run can last for days, so a deploy can land in the middle of one. Runs in progress carry a `ThreadState` that older code saved, so new code must still read it.
- `discord-api-types` is a type-only import. Add each enum member that the code needs at runtime to `src/lib/discord-enums.ts`.
