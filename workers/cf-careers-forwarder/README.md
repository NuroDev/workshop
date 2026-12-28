# @workers/cf-careers-forwarder

A Worker that posts new Cloudflare roles to Discord. Every day at 09:00 UTC a Workflow reads Cloudflare's public [Greenhouse](https://boards.greenhouse.io/cloudflare) board and finds the Trust & Safety roles with a London office. It posts each one that it has not posted before, with an **Open listing** and an **Ignore** button.

## Setup

```bash
pnpm install
cp .env.example .env
```

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications), and copy its **Public Key** into `DISCORD_PUBLIC_KEY` in `cloudflare.config.ts`.
2. Add a bot to the application, and invite it to the server with the **Send Messages** permission.
3. Copy the id of the channel to post in into `DISCORD_CAREERS_CHANNEL_ID` in `cloudflare.config.ts`.
4. Set the bot token, which the command prompts for.

    ```bash
    pnpm exec cf workers secrets update DISCORD_BOT_TOKEN --worker cf-careers-forwarder --type secret_text
    ```

5. Deploy the Worker, then set the application's **Interactions Endpoint URL** to `https://cf-careers-forwarder.<subdomain>.workers.dev/interactions`. Discord sends a signed PING to the URL before it saves it, so the public key must be right first.

## Secrets

- `DISCORD_BOT_TOKEN`: the token of the bot that posts the roles. Put it in `.env` for local development.

## Local development

Start the dev server from this folder. It listens on http://localhost:5173.

```bash
pnpm dev
```

Start a run without waiting for the schedule, then read its status and steps.

```bash
curl -X POST http://localhost:5173/cdn-cgi/local/explorer/api/workflows/cf-careers-forwarder/instances -H 'Content-Type: application/json' -d '{}'
curl http://localhost:5173/cdn-cgi/local/explorer/api/workflows/cf-careers-forwarder/instances/<id>
```

A run with a real token posts to the real channel, because `DISCORD_CAREERS_CHANNEL_ID` is the same everywhere. The local seen list starts empty, so the first run announces every open role that matches. To test without posting, put the ids of those roles in the local list first.

```bash
pnpm exec cf kv keys put seen-job-ids --namespace-id ec2b805821954b09b72fdab5fd7aa93f --local --body '["8153015"]'
```

## How it works

1. The Workflow reads the board's offices. Greenhouse lists a job under each office it has, so the Workflow collects those into one role with all its offices.
2. It drops the roles in the seen list, a JSON array of job ids under `seen-job-ids` in the `CAREERS_STATE` KV namespace.
3. It posts each new role in a step of its own, so a failed post retries alone. The job id is the message's nonce, so Discord does not post a role twice when a retry follows a lost response.
4. It adds the roles that it posted to the seen list.

A post that Discord refuses with a `4xx` status other than `408` or `429` is not retried, because the same post fails again. A role that Discord still refuses after the retries stays off the seen list, and the run ends as `errored` with the role's id in the error. The next run tries that role again. A seen list that is not a JSON array of strings also fails the run, because reading it as empty would announce every role again.

Discord sends button clicks to `POST /interactions`, which checks their Ed25519 signature. **Ignore** greys the message out and removes its buttons. It stores nothing, because a posted role is already in the seen list.

## Operations

- To see the latest runs, and the steps and errors of one, run these commands.

    ```bash
    pnpm exec cf workflows instances list --workflow-name cf-careers-forwarder
    pnpm exec cf workflows instances get <id> --workflow-name cf-careers-forwarder
    ```

- To start a run now, run `pnpm exec cf workflows instances create cf-careers-forwarder`.
- To announce a role again, remove its id from `seen-job-ids`.
- One instance runs at a time, so that two cannot overwrite each other's additions to the seen list.
- A preview deploy binds a seen list of its own but the same channel, so a run there can post a role that production already posted.
