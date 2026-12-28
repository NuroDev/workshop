# @nurodev/durable-discord-presence

Read [`README.md`](./README.md) before you change the public API, the client, or how the gateway reconnects.

- `discord-api-types` is a type-only import here, because it is CommonJS and a value import bundles all of it into consumers. Add each enum member that the code needs at runtime to `src/utils/discord-enums.ts`.
- Deployed objects hold values written by older versions. A stored value that fails its schema reads as missing, so a stricter `PresenceSchema` hides a user's presence until their next update.
- A Durable Object class for a test goes in both `__tests__/worker.ts` and the `durableObjects` of `vite.config.ts`.
