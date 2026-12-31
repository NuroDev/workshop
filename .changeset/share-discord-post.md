---
'@nurodev/workers-utils': minor
---

Add `postEmbed` at `@nurodev/workers-utils/discord`.

It posts one embed to a Discord webhook and returns a `Result`. A failure is a `DiscordPostError`, which leaves out the webhook URL and says in `isPermanent` whether a retry can help.
