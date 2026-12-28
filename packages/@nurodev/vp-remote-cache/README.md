# @nurodev/vp-remote-cache

A Cloudflare Worker that serves a private [remote cache](https://viteplus.dev/guide/remote-caching) for Vite+ tasks. When a task runs with inputs that did not change, the Vite+ client downloads the output from this Worker instead of running the task. The index of the entries lives in a D1 database, and their files in an R2 bucket.

It is a port of VoidZero's [`vite-plus-remote-cache-cloudflare`](https://github.com/voidzero-dev/vite-plus-remote-cache-cloudflare) at commit `a82f8f0`, which has the MIT license. [What differs from upstream](#what-differs-from-upstream) lists the changes.

The package is private, so only a Worker in this repository can use it. [`workers/vp-remote-cache`](../../workers/vp-remote-cache) hosts it.

## Setup

1. Add the package to the Worker that hosts it.

    ```json
    {
    	"dependencies": {
    		"@nurodev/vp-remote-cache": "workspace:*"
    	}
    }
    ```

2. Export the Worker from the entry of the host.

    ```ts
    export { default } from '@nurodev/vp-remote-cache';
    ```

3. In `cloudflare.config.ts`, bind the storage and the token, set both flags, and run the schedule. The names of the bindings and the schedule are fixed. The Worker cleans up only on `*/5 * * * *`.

    ```ts
    import { bindings, defineConfig, triggers } from 'cf/config';

    import * as entrypoint from '#/index.ts' with { type: 'cf-worker' };

    export default defineConfig({
    	worker: {
    		compatibilityFlags: ['enable_request_signal', 'nodejs_compat'],
    		entrypoint,
    		env: {
    			ARTIFACTS: bindings.r2({
    				name: 'my-remote-cache',
    			}),
    			CACHE_TOKEN: bindings.secret(),
    			INDEX: bindings.d1({
    				name: 'my-remote-cache',
    			}),
    		},
    		name: 'my-remote-cache',
    		triggers: [
    			triggers.scheduled({
    				schedule: '*/5 * * * *',
    			}),
    		],
    	},
    });
    ```

4. After the first deploy, apply the migrations of this package to the database. Run the command from the folder of the host. Until then the Worker answers 503.

    ```bash
    pnpm exec cf d1 migrations apply <database-id> --dir node_modules/@nurodev/vp-remote-cache/migrations
    ```

5. Register a namespace. A namespace is the `<name>` in `/projects/<name>`, and one row of the `scopes` table. Only a workflow run that matches the endpoint, both IDs, and the branch of the row may upload to it.

    ```sql
    INSERT INTO scopes (scope_id, endpoint, repository, repository_id, repository_owner_id, branch)
    VALUES (
      'my-project',
      'https://my-remote-cache.example.workers.dev/projects/my-project',
      'my-org/my-repo',
      '<repository-id>',
      '<owner-id>',
      'refs/heads/main'
    );
    ```

    - `endpoint` is the URL that the client uses, without a trailing slash.
    - `repository` is a label for people. The Worker does not compare it.
    - `repository_id` and `repository_owner_id` are the numeric IDs that GitHub gives the repository and its owner. To read them, run `gh api repos/my-org/my-repo --jq '.id, .owner.id'`.
    - `branch` is the full ref of the only branch whose pushes may upload.

6. Point the Vite+ client at the namespace. Give the job the `id-token: write` permission, or it cannot upload.

    ```bash
    VP_REMOTE_CACHE_URL=https://my-remote-cache.example.workers.dev/projects/my-project
    VP_REMOTE_CACHE=read-write
    VP_REMOTE_CACHE_HEADER_X_REMOTE_CACHE_TOKEN=<the value of CACHE_TOKEN>
    ```

When a later version of this package adds a migration, apply it before you deploy the code that needs it.

## Bindings

- `ARTIFACTS`: the R2 bucket that holds the value and the files of each entry.
- `CACHE_TOKEN`: the secret that every request must carry in the `X-Remote-Cache-Token` header. Anyone who has it can read every entry, but cannot upload. An empty value refuses every request.
- `INDEX`: the D1 database that holds the namespaces and the index of the entries.

## Who may read and upload

Every request needs the cache token. The Worker checks it before it does anything else.

An upload also needs an [OIDC token](https://docs.github.com/en/actions/concepts/security/openid-connect) that GitHub signs for the workflow run. The Vite+ client asks for one when the job has the `id-token: write` permission. The Worker checks the signature and the times, then compares the claims with the row of the namespace in the `scopes` table. The run must be a push to the registered branch of the registered repository.

This keeps the output of unreviewed code out of the cache. A later build restores what is in the cache, and some builds get deployed. The `pull_requests` column of `scopes` would let the run of a pull request upload. Leave it at `0`.

## How it works

- `POST /projects/<name>/fetch` finds the entries of a key. When the key has none, it uses the key that last succeeded with the same secondary key.
- `POST /projects/<name>/store` uploads an entry. It reserves space in D1, writes the objects to R2, then publishes the entry in one D1 transaction. A client never sees half an entry. A key keeps its newest 8 entries.
- `GET /projects/<name>/blob/<id>` downloads the output files of an entry.

On each run of the schedule, the Worker deletes up to 16 entries that expired or were replaced, and what failed uploads left behind.

The Vite+ client sets the wire format, which is CBOR and `multipart/form-data`. `src/lib/limits.ts` holds the largest size of each field and body.

Each request logs one line with its operation, status, and `outcome`. The outcome of a failed request is a code from [`src/lib/errors.ts`](./src/lib/errors.ts). An upload also logs the workflow run that sent it. The `X-Request-Id` header of a response has the `requestId` of its line.

An error response is plain text. A client can retry a 503 after 60 seconds, and its body names the cause.

| Status | Meaning                                                        |
| ------ | -------------------------------------------------------------- |
| 400    | The request is malformed.                                      |
| 401    | The cache token or the GitHub token is missing or wrong.       |
| 403    | The GitHub token is valid, but its run may not upload.         |
| 404    | The route, the namespace, the entry, or the blob is not found. |
| 413    | A field, a body, or a set of headers is past its limit.        |
| 500    | The Worker failed in a way that it does not expect.            |
| 503    | The Worker cannot serve the request now.                       |

## Development

The tests run in the Workers runtime with a local database and bucket, and with GitHub mocked.

```bash
pnpm test:watch
```

## What differs from upstream

- **Reads need a token.** Upstream serves only public repositories, and anyone can read.
- **A private repository may upload.** Upstream refuses a token whose `repository_visibility` is not `public`. Every other check of the token is the same.
- **WebCrypto verifies the GitHub token**, not the `jose` package, to avoid a dependency.
- **A row of SQL registers a namespace.** Upstream has an operator CLI for that.
- **The limits are constants**, not variables.
- **The log has no sampling and no D1 statistics**, and there is no `X-Remote-Cache-Deployment` header.

The migrations and the SQL statements are the same as upstream's. Together they make sure that an entry is published whole and that a namespace stays within its quota.
