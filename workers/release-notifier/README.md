# @workers/release-notifier

A Worker that posts the npm releases of this repository to Discord. [`release.yml`](../../.github/workflows/release.yml) stages each new version on npm, and a maintainer then approves or rejects it with 2FA. The Worker posts when a version is staged, with the commands that approve and reject it, and posts again when that version is released or rejected.

npm sends no event for a staged version, so a [Workflow](https://developers.cloudflare.com/workflows/) reads the staged list every five minutes. The Worker has no public URL.

## Setup

Run the commands from this folder.

1. Install the dependencies.

    ```bash
    pnpm install
    ```

2. In Discord, open **Edit Channel > Integrations > Webhooks**, create a webhook, and copy its URL.
3. On npm, open **Access Tokens > Generate New Token**. Set the permission of **Packages and scopes** to **Read-only**, and select only the packages to announce. The Worker announces every staged version that the token can see.
4. Check that the token can list staged versions. This command must print `200`.

    ```bash
    read -rs NPM_STAGE_TOKEN
    curl -s -o /dev/null -w '%{http_code}\n' -H "Authorization: Bearer $NPM_STAGE_TOKEN" 'https://registry.npmjs.org/-/stage?page=0&perPage=100'
    ```

    npm does not document which permission the list needs, and nobody has verified that **Read-only** is enough. If the command prints `401` or `403`, create a token with **Read and write (stage only)** instead. That token can stage a version, but it cannot publish one. Also check that the list shows a version that is staged now, because npm might leave out what the token cannot read.

5. Write both [secrets](#secrets) to a file outside the repository, such as `~/release-notifier.env`, in the format of `.env.example`. Deploy with that file, then delete it. The first deploy needs the file, because a Worker that does not exist yet cannot hold secrets.

    ```bash
    pnpm run deploy --secrets-file ~/release-notifier.env
    ```

    The first deploy also creates the KV namespace for `RELEASES_STATE`, because `cloudflare.config.ts` gives it no id. If the command asks, create a new namespace. Later deploys keep the same one.

## Secrets

- `DISCORD_WEBHOOK_URL`: the URL of the webhook. Anyone who has it can post to the channel.
- `NPM_STAGE_TOKEN`: the npm token that reads the staged list. The Worker sends it only to `registry.npmjs.org`.

To replace one, run this command, which prompts for the value.

```bash
pnpm exec cf workers secrets update NPM_STAGE_TOKEN --worker release-notifier --type secret_text
```

Replace the npm token before it expires. After that, every run fails and nothing is posted.

## Local development

A local run with real secrets posts to the real channel, so develop against the tests. They run the Workflow with npm and Discord mocked.

```bash
pnpm test:watch
```

## How it works

The Workflow keeps a tracked list, a JSON array under `tracked-releases` in the `RELEASES_STATE` KV namespace. It holds each release that was announced as staged and has no announced outcome yet.

1. The run reads the tracked list and every page of npm's staged list. An approved or rejected version leaves the staged list, and npm does not say which happened. For each tracked release that left, the run asks the registry whether the version is public.
2. It posts what changed, with each post in a step of its own, so a failed post retries alone.

    | Tracked as         | In the staged list | Version is public | What happens                              |
    | ------------------ | ------------------ | ----------------- | ----------------------------------------- |
    | Nothing            | Yes, `validating`  | Not checked       | Nothing, until npm finishes its checks    |
    | Nothing            | Yes                | Not checked       | Posts `staged`, and tracks it as `staged` |
    | Either             | Yes                | Not checked       | Tracks it as `staged`                     |
    | Either             | No                 | Yes               | Posts `released`, and stops tracking it   |
    | `staged`           | No                 | No                | Tracks it as `awaiting-outcome`           |
    | `awaiting-outcome` | No                 | No                | Posts `rejected`, and stops tracking it   |

3. It saves the tracked list once, if it changed.

A rejection is posted one run late, about five minutes after the run that first missed the version. The registry can take a while to serve an approved version, and the extra run keeps the Worker from calling it rejected.

The next run picks up what a run could not do.

- When Discord does not accept a post after the retries, the release stays as it was in the tracked list. The run ends as `errored`, and the next run posts it again. A `4xx` status other than `408` or `429` is not retried within a run, because the same post fails again.
- When npm's list or the tracked list cannot be read, the run ends as `errored` and posts nothing. Reading either as empty would post wrong announcements.
- When the check of one version fails, the run logs a warning and the next run checks that version again.

Each announcement is posted at least once. A second copy can appear when Discord saves a post but its answer is lost, or when the tracked list cannot be saved.

The Worker cannot see everything.

- A version that is approved or rejected before a run has posted it as staged is never announced.
- The registry hides a private package, so an approved version of one is posted as rejected.

## Operations

- To see the latest runs, and the steps and errors of one, run these commands.

    ```bash
    pnpm exec cf workflows instances list --workflow-name release-notifier
    pnpm exec cf workflows instances get <id> --workflow-name release-notifier
    ```

- To start a run now, run `pnpm exec cf workflows instances create release-notifier`. One instance runs at a time, so that two cannot overwrite each other's tracked list.
- To follow the logs, run `pnpm exec cf observability tail --worker release-notifier`. The error for a refused post has the HTTP status but leaves out the webhook URL.
- The traces of the Worker record the full URL of each request, and that includes the webhook URL. Treat access to them like access to the secret.
- To announce a staged release again, remove its entry from `tracked-releases`.
- A preview deploy runs nothing, because a Preview gets no Workflow or schedule of its own. It also gets no `RELEASES_STATE` binding, so it cannot touch the production list.
