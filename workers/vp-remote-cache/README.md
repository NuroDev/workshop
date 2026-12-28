# @workers/vp-remote-cache

A private [remote cache](https://viteplus.dev/guide/remote-caching) for the Vite+ tasks of this repository. When CI runs a task whose inputs did not change, it downloads the output from this Worker instead of running the task. Entries live in a D1 database, `INDEX`, and their files in an R2 bucket, `ARTIFACTS`.

This Worker hosts [`@nurodev/vp-remote-cache`](../../packages/@nurodev/vp-remote-cache), which holds the code. Its README covers the routes, the error responses, and who may read and upload.

## Setup

Run the commands from this folder. Finish every step before you merge the CI change that turns the cache on. Until then CI still passes, but every request to the cache fails.

1. Install the dependencies, and create a random token.

    ```bash
    pnpm install
    openssl rand -hex 32
    ```

2. Write the token to a file outside the repository, such as `~/vp-remote-cache.env`, in the format of `.env.example`. Deploy with that file, then delete it. The first deploy needs the file, because a Worker that does not exist yet cannot hold secrets. The deploy also creates the database and the bucket, both named `vp-remote-cache`.

    ```bash
    pnpm run deploy --secrets-file ~/vp-remote-cache.env
    ```

3. Find the `uuid` of the database. The commands on this page call it `<database-id>`.

    ```bash
    pnpm exec cf d1 list --name vp-remote-cache
    ```

4. Apply the migrations of the package, then the migration of this Worker. The first command creates the tables. The second registers this repository as the only one that may upload. Until then the Worker answers 503.

    ```bash
    pnpm exec cf d1 migrations apply <database-id> --dir node_modules/@nurodev/vp-remote-cache/migrations
    pnpm exec cf d1 migrations apply <database-id> --dir migrations
    ```

5. Make R2 delete objects that the Worker lost track of. An entry lasts 7 days, so an object that is 9 days old belongs to no entry.

    ```bash
    pnpm exec cf r2 buckets lifecycle replace vp-remote-cache --rules '[{"id":"remote-cache-generations","enabled":true,"conditions":{"prefix":""},"deleteObjectsTransition":{"condition":{"type":"Age","maxAge":777600}},"abortMultipartUploadsTransition":{"condition":{"type":"Age","maxAge":86400}}}]'
    ```

6. Give GitHub Actions the same token. The command prompts for the value.

    ```bash
    gh secret set VP_REMOTE_CACHE_TOKEN
    ```

When the package or this Worker adds a migration later, apply it with the same two commands before you deploy the code that needs it.

## Secrets

- `CACHE_TOKEN`: the token that every request must carry in the `X-Remote-Cache-Token` header. Anyone who has it can read every entry, but cannot upload. GitHub Actions holds the same value as `VP_REMOTE_CACHE_TOKEN`.

## How CI uses it

The `verify` job in [`ci.yml`](../../.github/workflows/ci.yml) sets the `VP_REMOTE_CACHE*` variables. A push to `main` reads and uploads. Any other run only reads. The root `vite.config.ts` does not name the cache, so a local `vp run` never contacts it.

A failed request to the cache never fails a task. To see what the cache did in a run, use `vp run --last-details`.

## Who may upload

The row in [`migrations/0001_workshop_namespace.sql`](./migrations/0001_workshop_namespace.sql) registers the `workshop` namespace. Only a push to `main` of this repository may upload to it. The package README explains [the checks](../../packages/@nurodev/vp-remote-cache/README.md#who-may-read-and-upload).

## Operations

### Rotate the token

Run both commands with the same new value. They prompt for it. Between the two, CI runs without the cache.

```bash
pnpm exec cf workers secrets update CACHE_TOKEN --worker vp-remote-cache --type secret_text
gh secret set VP_REMOTE_CACHE_TOKEN
```

### Pause uploads

Reads go on, and an upload that is in progress cannot finish. To resume, set the column to `1`.

```bash
pnpm exec cf d1 query <database-id> --sql "UPDATE scopes SET writes_enabled = 0 WHERE scope_id = 'workshop'"
```

### Purge the namespace

Do this when an entry may be wrong or poisoned.

1. Turn the namespace off, and expire every entry. Every request for the namespace then gets a 404.

    ```bash
    pnpm exec cf d1 query <database-id> --sql "UPDATE scopes SET enabled = 0, writes_enabled = 0 WHERE scope_id = 'workshop'; UPDATE generations SET expires_at = 0, lease_until = min(lease_until, unixepoch()), gc_after = min(gc_after, unixepoch() + 600) WHERE scope_id = 'workshop'"
    ```

2. Wait 10 minutes, then turn it back on. If you turn it on sooner, a CI run that began before the purge can still download a file that a newer entry had replaced.

    ```bash
    pnpm exec cf d1 query <database-id> --sql "UPDATE scopes SET enabled = 1, writes_enabled = 1 WHERE scope_id = 'workshop'"
    ```

The schedule deletes the data, also while the namespace is off. It starts after 10 minutes, and deletes up to 16 entries every 5 minutes.

A purge does not reach the task cache that `ci.yml` keeps with `actions/cache`. To delete that too, run `gh cache delete --all`, which deletes every Actions cache of the repository.

### Follow the logs

```bash
pnpm exec cf observability tail --worker vp-remote-cache
```

Each request logs one line with its operation, status, and `outcome`. The package README explains [the fields](../../packages/@nurodev/vp-remote-cache/README.md#how-it-works).

## Local development

Change the behaviour in the package, and develop against its tests. The tests of this Worker start the built Worker with a local database and bucket.

```bash
pnpm test
```

`pnpm dev` starts the Worker, but its local database has no tables, so a request with the right token gets a 503.

## Previews

A preview deploy has its own empty database and bucket, and no schedule. The registered endpoint is the production URL, so a preview accepts no uploads.
