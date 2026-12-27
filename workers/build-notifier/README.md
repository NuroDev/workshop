# @workers/build-notifier

A Worker that posts finished [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) to Discord. Cloudflare sends an event to a queue when a build succeeds, fails, or is cancelled. The Worker reads the queue and posts an embed with the branch, the commit, the duration, and a link to the build. A successful build links to the URL that it deployed to, and a failed one shows the end of its log.

It is based on Cloudflare's [`workers-builds-notifications-template`](https://github.com/cloudflare/templates/tree/main/workers-builds-notifications-template).

## Setup

Run the commands from this folder.

1. Create the queue. It must exist before the first deploy.

    ```bash
    pnpm install
    pnpm exec cf queues create --queue-name build-events
    ```

2. In Discord, open **Edit Channel > Integrations > Webhooks**, create a webhook, and copy its URL. Use a private channel, because the log of a failed build goes there.
3. Create an [API token](https://dash.cloudflare.com/profile/api-tokens) with the account permissions **Workers Builds Configuration: Read** and **Workers Scripts: Read**.
4. Write both [secrets](#secrets) to a file outside the repository, such as `~/build-notifier.env`, in the format of `.env.example`. Deploy with that file, then delete it. The first deploy needs the file, because a Worker that does not exist yet cannot hold secrets.

    ```bash
    pnpm run deploy --secrets-file ~/build-notifier.env
    ```

5. Subscribe the queue to the builds of each Worker.

    ```bash
    QUEUE_ID=$(pnpm exec cf queues list | jq -er '.[] | select(.queue_name == "build-events") | .queue_id')

    for WORKER in build-notifier cf-careers-forwarder discord-presence pds site synology-registry valor; do
    	pnpm exec cf queues subscriptions create \
    		--name "builds-$WORKER" \
    		--source-type workersBuilds.worker \
    		--source-worker-name "$WORKER" \
    		--destination-type queues.queue \
    		--destination-queue-id "$QUEUE_ID" \
    		--events build.succeeded build.failed build.canceled \
    		--enabled
    done
    ```

A subscription covers one Worker, so a new Worker needs its own. Run the loop again with only its name.

## Secrets

- `BUILDS_API_TOKEN`: the token that reads the URLs of a Worker and the logs of a build. Do not name it `CLOUDFLARE_API_TOKEN`, because the `cf` CLI signs in with that name.
- `DISCORD_WEBHOOK_URL`: the URL of the webhook. Anyone who has it can post to the channel.

To replace one, run this command, which prompts for the value.

```bash
pnpm exec cf workers secrets update DISCORD_WEBHOOK_URL --worker build-notifier --type secret_text
```

## Local development

Nothing sends events to a local queue, so develop against the tests. They deliver events to the Worker, with Cloudflare and Discord mocked.

```bash
pnpm test:watch
```

## How it works

1. The Worker routes the event by its type with the `QueueController` of [`@nurodev/workers-utils`](../../packages/@nurodev/workers-utils), then checks it against a schema. It logs and drops an event that does not match, because a retry cannot fix it. A cancelled build can arrive as a failed one, so the schema also decides the status.
2. For a successful build it reads the deployed URL. For the production branch that is the first custom domain, or else the `workers.dev` URL if it is on. For any other branch it is the URL of the branch's Preview.
3. For a failed build it reads the log, up to 20 pages, and keeps the last 15 lines that are not blank.
4. It posts the embed to the webhook.

When a read in step 2 or 3 fails, the Worker logs a warning and posts without the URL or the log. When Discord refuses the post, the queue delivers the message again after 30 seconds. After three retries it drops the message.

The production branch is the `PRODUCTION_BRANCH` binding in `cloudflare.config.ts`, which is `main`. Every other branch counts as a preview, and every commit links to GitHub.

## Operations

- A deploy from a laptop sends no event, so it posts nothing. Only Workers Builds does.
- To see which Workers are subscribed, run `pnpm exec cf queues subscriptions list`.
- To follow the logs, run `pnpm exec cf observability tail --worker build-notifier`. The error for a refused post has the HTTP status but leaves out the webhook URL.
- The traces of the Worker record the full URL of each request, and that includes the webhook URL. Treat access to them like access to the secret.
- A preview deploy has no queue, because a Preview cannot consume one, so it posts nothing.
