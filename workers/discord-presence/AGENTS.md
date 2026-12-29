# @workers/discord-presence

This Worker only hosts [`@nurodev/durable-discord-presence`](../../packages/@nurodev/durable-discord-presence/AGENTS.md). Change behaviour there, and only bindings and deploy settings here.

Read [`README.md`](./README.md) before you run the dev server or change a binding.

- Use a test bot's token locally. The production token cuts off the deployed Worker, because one token holds one gateway session.
- The tests start the built Worker. Run them with `pnpm test`, which builds it first.
- `workers/site-classic` reads the presence through a service binding to this Worker.
