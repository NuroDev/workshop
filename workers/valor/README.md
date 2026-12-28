# @workers/valor

A Worker that follows the matches of the Valorant Champions Tour in a Discord forum. Each match gets a thread, which pings `@here` once when the match starts. The first message is a live scoreboard. The score of each map and the result follow as messages, each with the player stats in a section that starts closed, and then the thread is archived.

It has no public URL. It runs only as a [Workflow](https://developers.cloudflare.com/workflows/), every hour.

## Setup

Run the commands from this folder.

1. Install the dependencies.

    ```bash
    pnpm install
    ```

2. In Discord, create a forum channel. The Worker sets the tags below on a thread when the forum has them, and skips the others.
    - The region: `Americas`, `China`, `EMEA`, `Pacific`, or `International`
    - The event: `Kickoff`, `Stage`, `Masters`, or `Champions`
    - The tier: `VCT`
    - The status: `Live`, `Completed`, or `Forfeited`
3. Create a [bot](https://discord.com/developers/applications) and add it to the server. In the forum it needs **View Channel**, **Send Messages**, **Send Messages in Threads**, **Create Public Threads**, **Manage Threads**, and **Mention @everyone, @here, and All Roles**.
4. Write both [secrets](#secrets) to a file outside the repository, such as `~/valor.env`, in the format of `.env.example`. Deploy with that file, then delete it. The first deploy needs the file, because a Worker that does not exist yet cannot hold secrets.

    ```bash
    pnpm run deploy --secrets-file ~/valor.env
    ```

## Secrets

- `DISCORD_BOT_TOKEN`: the token of the bot.
- `DISCORD_CHANNEL_ID`: the id of the forum channel.

To replace one, run this command, which prompts for the value.

```bash
pnpm exec cf workers secrets update DISCORD_BOT_TOKEN --worker valor --type secret_text
```

## Local development

A local run posts to the real forum, so develop against the tests. They run the Workflow with VLR.gg and Discord mocked.

```bash
pnpm test:watch
```

The tests cannot show how Discord renders a message. After a change to one, deploy with the id of a test forum first.

## How it works

`ValorWorkflow` extends the `ValorantWorkflowEntrypoint` of [`@nurodev/vlr-gg`](../../packages/@nurodev/vlr-gg), which finds the matches, polls them, and calls the hooks. Its README explains the timing and the retries. This Worker adds only what goes to Discord.

- The state that the hooks pass on is the id of the thread. The first message of a forum thread has the same id.
- When the first post fails, the next message starts the thread instead, without a ping or a scoreboard.
- When the tracking ends, the scoreboard gets its last edit, which says how the match ended.
- A failed scoreboard edit is logged and not retried. The next round replaces it, and a failed last edit does not stop the archive.
- The last map gets no message of its own, because the result has its score.
- An archived thread is not locked, so a reply opens it again.

## Operations

- To list the runs, run `pnpm exec cf workflows instances list valor`. The run of a match has the id `match-<id>`, with the id from its VLR.gg URL.
- To follow the logs, run `pnpm exec cf observability tail --worker valor`.
- To stop following a match, pause its run. The next hourly run restarts one that was terminated.
- When Discord creates a thread but its answer is lost, the retry creates a second one, because Discord cannot tell that they are the same. Delete either.
