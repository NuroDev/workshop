---
'@nurodev/durable-discord-presence': minor
---

Add the `@nurodev/durable-discord-presence/config` export, with the `env` and `exports` that a `cloudflare.config.ts` needs. With the package as the `entrypoint`, a Worker that serves presence needs no source file. `env` reads `DISCORD_BOT_TOKEN` and `DISCORD_USER_IDS` from secrets. The export needs `cf`, which is now an optional peer dependency.
