# Software factory

A self-hosted Cloudflare Worker for GitHub issue triage, approved sandbox reproduction, and candidate package previews. Inspired by Astro's private factory implementation, with repository-neutral configuration. Pull request review deliberately contains only a placeholder.

## Setup

Requires Node 24, pnpm, a Cloudflare account with Workers Paid and Containers access, Workers AI, an R2 bucket, and a GitHub App. Docker is needed for local sandbox execution and container image builds.

1. Clone this workspace and run `pnpm install` from its root.
2. Create a GitHub App. Set its webhook URL to `https://YOUR-WORKER.workers.dev/channels/github/webhook` and choose a random webhook secret. Subscribe to **Issues**, **Issue comment**, and **Pull request** events.
3. Grant repository **Issues: read/write**, **Pull requests: read/write**, and **Contents: read**. For candidate fixes, grant **Contents: read/write**; for publishing, also grant **Actions: read/write** and **Checks: read**. No workflows-write permission is required. Install the App on the repositories you want to connect.
4. Set the Worker name in `wrangler.jsonc`. The bot login is discovered from the authenticated GitHub App (`GET /app`), since issue events do not reliably include it. `FACTORY_MODEL` defaults to `cloudflare/@cf/zai-org/glm-5.3-flash`; repository config can override it with `model`. Configure Workers AI / AI Gateway spending limits in your Cloudflare account.
5. Convert the downloaded App key to PKCS#8: `openssl pkcs8 -topk8 -nocrypt -in github-app.pem -out github-app.pkcs8.pem`. Keep both files outside the checkout. Set `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, and `GITHUB_WEBHOOK_SECRET` with `pnpm exec wrangler secret put NAME --cwd workers/factory`. The private-key secret accepts a PEM with actual newlines or literal `\n` separators. For local development, copy `.env.example` to `.env` and fill it in.
6. Create the R2 bucket named in `wrangler.jsonc`: `pnpm exec wrangler r2 bucket create software-factory-reproductions`. Keep public bucket access disabled. Add a fallback cleanup rule: `pnpm exec wrangler r2 bucket lifecycle add software-factory-reproductions factory-cleanup reproductions/ --expire-days 31`.
7. Run `pnpm --filter @workers/factory dev` locally, or `pnpm deploy:factory` to build, type-check, and deploy. `pnpm preview:factory` and `pnpm versions:factory` also run through Turbo with build/typecheck prerequisites. Deployment declares the issue agent and Sandbox SQLite classes through Wrangler `exports`, creates bindings, and builds the container image.
8. Copy `templates/factory.example.json` to `.github/factory.json` in each connected repository's **default branch**. Replace its `$schema` URL with your deployed Worker's public `/schema.json` endpoint. A missing config opts the repository out. Invalid or unknown options fail closed.

The template is implemented in this monorepo and uses its root dependency catalog and TypeScript config. To extract it into a standalone repository, replace `catalog:` versions with the corresponding versions from `pnpm-workspace.yaml`, and inline the root `tsconfig.json` compiler options. Preserve the lockfile/version pins when doing so.

## Configuration and commands

`GET /schema.json` publicly serves JSON Schema generated directly from the Valibot runtime schema. Deployment makes this URL public; no shared hosted schema service is required. Configuration is read from the default branch for each job and rechecked before results cause GitHub mutations. Repository configuration cannot select a different provider or inject credentials.

| Option                                     | Default                | Effect                                                                                     |
| ------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------ |
| `issues.enabled`                           | `true`                 | Enable all issue features, including automatic classification                              |
| `issues.applyLabels`                       | `false`                | Add suggested existing labels, preserving all current labels                               |
| `issues.applyType`                         | `false`                | Apply GitHub's actual Bug, Feature, or Task issue type; unsupported types produce a notice |
| `issues.reproduction.enabled`              | `false`                | Allow a repository writer to approve sandbox execution                                     |
| `issues.fix.enabled`                       | `false`                | Automatically attempt a candidate fix after an approved successful reproduction            |
| `issues.fix.publish`                       | `false`                | Dispatch the default-branch preview workflow after a candidate fix is generated            |
| `issues.fix.workflow`                      | `factory-preview.yml`  | Maintainer-owned workflow filename                                                         |
| `issues.reproduction.upload.enabled`       | `false`                | Upload successful reproductions as expiring downloads                                      |
| `issues.reproduction.upload.retentionDays` | `7`                    | Download lifespan, 1 to 30 whole days                                                      |
| `commands.enabled`                         | `true`                 | Allow writer-only bot commands                                                             |
| `model`                                    | Worker `FACTORY_MODEL` | Override the model with a `cloudflare/@cf/...` Workers AI model ID                         |
| `pullRequests.enabled`                     | `false`                | Upsert the future-review placeholder on PR events                                          |

Post a comment containing exactly `@your-factory classify`, `@your-factory reproduce`, or `@your-factory preview`. The `[bot]` suffix is optional in mentions. Commands from bots, edited comments, quoted mentions, PR comments, and users without current write access are ignored. Maintainers and administrators qualify; author association alone never grants access. Reproduction always requires this explicit approval. When fix generation is enabled, approving reproduction also allows the subsequent fix attempt.

The preview command requires a successful approved reproduction for the same issue text and the same current default-branch commit. If either changed, reproduce again. Commands respect feature toggles. No issue is automatically closed, including issues classified as ignorable.

## Reproduction downloads

Enable `issues.reproduction.upload.enabled` to retain successful reproductions. The agent creates `/workspace/reproduction.tar.gz` containing a minimal reproduction and README. The Worker streams at most 10 MiB from the sandbox into private R2 storage, with an unguessable download token. The reproduction details include the link and expiry. Download URLs use the incoming webhook request origin, persisted with the job for background execution. Configure GitHub to deliver to the hostname you want in download links; forwarded-host headers are not used. These are bearer links: anyone holding one can download the archive, including archives from private repositories. Treat downloaded code as untrusted.

To restrict downloads to approved accounts, see Cloudflare's [Protect an R2 Bucket with Cloudflare Access](https://developers.cloudflare.com/r2/tutorials/cloudflare-access/) guide for identity-provider setup and Allow policies. This template serves downloads through the Worker, so apply [hostname-based Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) to its `/reproductions/*` path on the hostname used by your GitHub App webhook URL. Protect or disable every alternate download hostname, including `workers.dev` and preview URLs. Keep `/channels/github/webhook` reachable by GitHub without interactive login and `/schema.json` public. Keep the R2 bucket private: connecting a bucket custom domain as shown in the R2 guide would introduce a separate download route that bypasses this Worker's expiry checks. Access is an optional deployment configuration, not enabled by this template.

The download route refuses access at expiry and disables caching. The issue DO schedules deletion before upload, with retry/backoff for failed deletions. The bucket lifecycle rule is a fallback if the Worker is removed or cleanup exhausts retries; physical deletion can therefore lag link expiry. R2 lifecycle processing is asynchronous. Upload failures preserve the reproduction evidence and report the missing download; fixes can still proceed when enabled.

## Architecture choices

GitHub API calls use `@octokit/rest` and `@octokit/auth-app`, with repository-scoped installation tokens and bindings imported from `cloudflare:workers`. Factory response schemas still validate API data before it enters durable state.

All validation schemas live under `src/schemas/` and use Valibot. `src/agents/` holds typed Flue agents; `src/tools/` holds trusted tools; `src/skills/<name>/SKILL.md` holds build-packaged skills. Hono's typed factory lives in `src/utils/hono.ts`; comment rendering lives in `src/utils/summary.ts`. The React hook lint rule is disabled only for Flue agent files because Flue explicitly permits conditional tool and skill declarations.

Wrangler generates secrets, variables, and R2/AI bindings. `src/env.d.ts` refines the global `Env` with the two DO namespace types because Flue's generated JavaScript entrypoint does not expose TypeScript RPC declarations to Wrangler. `src/cloudflare.ts` is Flue's extra-export module: it exports the Sandbox DO and installs Cloudflare tracing with content capture disabled. Without that instrumentation override, Flue's default tracing includes model/tool content.

Turbo uses strict environment filtering. Deploy/preview/version tasks pass `CLOUDFLARE_*` and `WRANGLER_*` through so CI credentials and Wrangler settings reach the CLI. These tasks are uncached; credentials are not cache keys.

Cloudflare Workflows would be useful once reproduction becomes independently resumable checkout, setup, reproduction, fix, and publish stages, or requires long human approval waits. Keep the issue DO as the owner and let workflow steps report back via RPC. Steps need idempotent effects and persisted artifacts; a recreated sandbox loses its filesystem. The current Flue agent already persists execution and supports retrying scheduled tasks, so this iteration does not add a second orchestration system. [Workflow retries](https://developers.cloudflare.com/workflows/build/sleeping-and-retrying/).

The [Flue GitHub channel](https://flueframework.com/docs/ecosystem/channels/github/) handles body limits, signature verification, JSON parsing, and ping responses at `/channels/github/webhook`. Application code validates routing fields and retains installation-token authentication, writer checks, durable delivery deduplication, and single-comment updates.

A versioned reusable GitHub workflow is the next simplification for preview publishing. It can retain separate unprivileged build and privileged reporting jobs behind a small `workflow_call` interface; a single composite action cannot preserve that job boundary. Marketplace actions may later package reusable steps, but publishing/versioning those is deferred. [Reusable workflows](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows).

## Preview packages

The [pkg.pr.new CLI](https://github.com/stackblitz-labs/pkg.pr.new/blob/main/packages/cli/index.ts) requires a GitHub Actions run; Factory App credentials alone do not support publishing directly from a Cloudflare sandbox.

Install the [pkg.pr.new GitHub App](https://github.com/stackblitz-labs/pkg.pr.new) on the target repository. Copy `templates/factory-preview.yml` into its default branch at `.github/workflows/factory-preview.yml`. Adapt install, build, test, and package paths for that repository before enabling `issues.fix.publish`. Repositories using pnpm catalogs must publish with `--pnpm`.

The agent edits text files in a sandbox. Trusted Worker code reads the submitted paths, creates a candidate commit through the GitHub Git API, and creates a unique `factory/issue-...` branch. It never pushes to an existing/default branch, opens a second comment, or releases to npm. Git internals and `.github` changes are rejected. The workflow definition is taken from the default branch and checks out the exact candidate SHA passed separately as an input.

The build job has read-only repository access. A separate job, which never checks out candidate code, reports a `factory/preview-release` check. The Worker polls checks on the exact candidate SHA for up to 30 minutes, accepts only GitHub Actions reports and `https://pkg.pr.new` package URLs, and updates the same issue comment. A dispatch response is not treated as a successful publication.

## Runtime and boundaries

`Factory` is the only issue/PR coordinator: its Durable Object identity is `repo-{repositoryId}-issue-{number}`. Its extension exposes private RPC methods for admission, result submission, and `upsertSummaryComment()`. There are no public agent or RPC routes. Flue owns durable model execution, while the extension serializes jobs and GitHub writes. Reproduction/fix attempts use separate disposable Sandbox containers, which necessarily have their own infrastructure Durable Objects.

`max_instances: 5` caps simultaneous Sandbox containers across this deployment. Increasing it allows more concurrent reproduction/fix jobs but raises possible concurrent resource usage and cost; decreasing it limits that exposure but makes capacity failures more likely during bursts. It does not reserve five running containers or limit issue-agent DOs. There is no global sandbox queue: each issue serializes its own work, and capacity failures may require retrying the command. Account-level Container limits still apply.

Flue options live in `vite.config.ts`. Tracing is enabled, with prompt, response, and tool content excluded via `createCloudflareTracing({ content: false })`; this preserves execution diagnostics without putting private issue text or code into traces. Node compatibility is implicit at this compatibility date. Flue currently still adds the redundant flag to its generated config.

The Worker verifies raw webhook HMACs before Hono Standard Schema middleware validates the payload and routing headers with Valibot. Recent deliveries are deduplicated (256 per issue); queues are limited to 20. One attempt runs at a time, with Flue's 15-minute execution timeout and a 16-minute recovery watchdog. A lost/uncertain dispatch is reported as interrupted rather than silently running indefinitely. Retrying commands creates a fresh attempt.

Reproduction and fix sandboxes clone public GitHub repositories with `gitCheckout()`, then fetch and check out the exact approved base SHA. Private cloning is not supported. No App key, installation token, provider key, or publishing token enters the sandbox. Candidate changes support at most 40 regular text files and 1 MiB total, preserving existing executable bits. Binary files, symlinks, submodules, and truncated Git trees are unsupported. The sandbox can access the internet to install dependencies. Only approve execution of repositories/code you intend to run; model assertions are evidence to review, not a security guarantee.

Summary comments carry an author-checked recovery marker. They contain classification, expandable issue/reproduction details, candidate status/package links, expandable command help, and an AI warning. Model text is escaped before rendering. Missing/deleted summary comments are recovered or recreated. In a rare ambiguous GitHub POST response, marker lookup recovers the existing comment on retry.

## Development

From the workspace root:

```sh
pnpm --filter @workers/factory test
pnpm --filter @workers/factory build
pnpm check
pnpm typecheck
pnpm test
```

One Vitest config runs all factory tests in workerd through the Cloudflare plugin. It builds the actual Flue Worker and covers signed ingress, schemas, tool boundaries, SQLite DO storage, Flue scheduling, summary RPC, and real local R2 upload/download/expiry behavior, with GitHub HTTP responses intercepted by `msw` and `@msw/cloudflare`. Download tests use Hono's typed `testClient(app, env)` with real local R2. Signed ingress smoke tests retain `exports.default.fetch()` to cover the built Worker: Flue's channel does not expose a typed route schema, and the generated entrypoint is a Worker handler rather than a Hono instance. Coordinator policy tests use an in-memory base and replace only Flue dispatch, its compiled agent module, and the sandbox client. They exercise the real GitHub client, preview creation, archive validation, and R2 upload against MSW and local bindings. The test dependency optimizer bundles Flue's transitive CommonJS imports for workerd's ESM loader. Real App installation, Workers AI inference, container execution, and pkg.pr.new publishing need a deployed integration smoke test with your credentials. No deployment or publishing happens during unit tests.

Issue assessment starts with `src/skills/issue-assessment/SKILL.md`. It directs the model to activate `classify-issue-actionability`, `classify-issue-type`, `classify-issue-suggested-labels`, and `decode-issue-reproduction`, then submit one combined classification. Skills provide model instructions, not deterministic function calls. `issue-reproduction` remains a separate skill mounted only for writer-approved reproduction jobs.

Suggested labels include an evidence statement and `high`, `medium`, or `low` confidence in the summary. With `applyLabels` enabled, the Worker applies the selected existing label names regardless of confidence; confidence is advisory. Reproduction reports `reproduced`, `not-reproduced`, `not-applicable`, or `blocked`. Only `reproduced` can trigger an archive upload or automatic fix.
