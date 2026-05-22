---
name: new-app
description: Scaffold a new full-stack app worker at workers/<name>/ by cloning the foundation worker (TanStack Start + D1 + R2 + Better Auth) and rewriting its identifiers.
disable-model-invocation: true
---

# Scaffold a New App Worker (foundation template)

Create a new worker at `workers/$ARGUMENTS/` by cloning `workers/foundation/` and
rewriting its identifiers. Use this for full-stack apps that need TanStack Start,
D1, R2, Better Auth, and email. For a minimal Hono-only worker, use `/new-worker`
instead.

If `$ARGUMENTS` is empty, ask the user for the worker name. The name must be
kebab-case and must not already exist under `workers/`.

## Steps

1. **Validate** — confirm `workers/<name>/` does not exist. Abort if it does.

2. **Copy the foundation tree** — use `rsync` (or equivalent) to copy
   `workers/foundation/` → `workers/<name>/`, excluding generated/vendored paths:

    ```bash
    rsync -a \
    	--exclude 'node_modules' \
    	--exclude 'dist' \
    	--exclude '.wrangler' \
    	--exclude 'worker-configuration.d.ts' \
    	--exclude 'src/routeTree.gen.ts' \
    	workers/foundation/ workers/<name>/
    ```

3. **Rewrite `package.json`** — change the `name` field:
    - `@workers/foundation` → `@workers/<name>`

4. **Rewrite `wrangler.jsonc`** — replace every foundation-specific identifier:
    - `"name": "foundation"` → `"name": "<name>"`
    - `"compatibility_date"` → today's date (`YYYY-MM-DD`)
    - D1 binding: `"database_name": "foundation-data"` → `"<name>-data"`, and
      **clear `database_id`** (set it to `""`) — the user must create the D1
      database and paste the new ID in
    - R2 binding: `"bucket_name": "foundation-assets"` → `"<name>-assets"`
    - Workflow: `"name": "foundation-data-export"` →
      `"<name>-data-export"` (keep `binding` and `class_name` as-is unless the
      user wants to drop the export workflow)
    - Route: `"pattern": "foundation.nuro.dev"` → `"<name>.nuro.dev"`
      (or remove the `routes` block entirely if the user doesn't want a custom
      domain yet — confirm with the user)

5. **Rewrite `CLAUDE.md`** — replace the heading and any `foundation`-specific
   notes with a short description of the new worker. Keep the architecture/quick
   reference sections, since they still apply.

6. **Rewrite R2 lifecycle references** — in any docs or code that hard-code
   `foundation-assets`, replace with `<name>-assets`. Grep for `foundation` in
   the new worker directory and fix remaining references case-by-case (skip
   matches inside `src/db/migrations/` SQL snapshots — those are historical).

7. **Install + typegen**:

    ```bash
    pnpm install
    cd workers/<name> && pnpm exec wrangler types
    ```

8. **Post-scaffold checklist** — surface these to the user as manual follow-ups
   the skill cannot do:
    - Create the D1 database: `wrangler d1 create <name>-data`, then paste the
      returned `database_id` into `wrangler.jsonc`.
    - Create the R2 bucket: `wrangler r2 bucket create <name>-assets`.
    - Add the R2 lifecycle rule if the new app uses export zips (see
      `workers/<name>/CLAUDE.md` → "R2 lifecycle rules").
    - Set secrets locally in `.env` / `.dev.vars` (`BETTER_AUTH_SECRET`,
      `BETTER_AUTH_URL`) and via `wrangler secret put` for production.
    - Onboard the sending domain in the Cloudflare dashboard if email is used.
    - Run `pnpm db:generate && pnpm db:migrate:local` to initialise the
      local D1 schema.
    - Decide whether to keep or delete the data-export workflow and the
      associated `src/workflows/` + `src/emails/` pieces if not needed.
