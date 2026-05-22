---
name: upgrade-deps
description: Upgrade workspace dependencies (recursive, interactive) and propagate version changes into plans/ docs. Use when the user wants to bump dependencies across the monorepo (e.g. "upgrade deps", "update packages", "bump dependencies").
---

# Upgrade Dependencies

Bump workspace dependencies via `pnpm update -i -r` and keep `plans/` docs in sync with the new versions.

The `pnpm update -i` flow is interactive — you cannot drive it. The user must run it themselves.

## Steps

1. **Hand off the interactive update.** Ask the user to run `pnpm update -i -r` from the repo root. Suggest they invoke it in this session via:

    ```
    ! pnpm update -i -r
    ```

    Wait for them to confirm it has finished before continuing. Do not attempt to run it yourself.

2. **Diff the lockfile and manifests.** Once the user reports the update is done, inspect what actually changed:

    ```bash
    git status
    git diff --stat -- '**/package.json' 'package.json' pnpm-lock.yaml
    git diff -- '**/package.json' 'package.json'
    ```

    Build a list of `{ package, old version → new version, workspace(s) affected }`. The root `package.json`'s `workspaces.catalog` is the most likely place version strings changed — record every entry that moved.

3. **Update `plans/toolchain.md`.** This file pins versions for the major tools (pnpm, Turborepo, TypeScript, oxfmt, oxlint, Vitest, tsdown, wrangler, vite plugin, Tailwind, Drizzle, bumpp, etc.). For every dependency you found in step 2 that is mentioned there, update the version string. Don't invent entries for packages not already documented.

4. **Update workspace `plans/` files.** For each workspace whose `package.json` changed, check that workspace's `plans/architecture.md`, `plans/api.md`, and any other `plans/*.md` files for hard-coded version strings or version-sensitive guidance (e.g. "uses Hono v4"). Update only the lines that are now wrong — don't rewrite docs that just describe behaviour.

5. **Note breaking-change risks.** If any upgrade crossed a major version, surface it to the user with a one-liner per package (e.g. "hono 4 → 5: middleware signature changed"). Do not attempt the migration unless asked.

6. **Verify.** Run the verify suite to catch any breakage from the upgrades:

    ```bash
    pnpm check
    pnpm typecheck
    pnpm test
    ```

    If something fails because of a version bump, report it with the failing output. Don't roll back the upgrade — let the user decide whether to fix forward or revert.

7. **Summarise.** Report:
    - The list of upgraded packages with old → new versions
    - Which `plans/` files were updated
    - Any major-version jumps that need follow-up
    - Verify-suite result (pass / which step failed)

## Notes

- Don't run `pnpm update` non-interactively — the user wants to pick which packages to bump.
- Don't touch `pnpm-lock.yaml` by hand; only `pnpm update` should rewrite it.
- The `workspaces.catalog` in the root `package.json` is the canonical version source for shared deps. Workspace `package.json`s referencing `"catalog:"` don't need edits.
- If `patches/` entries reference a version that just changed, the patch may stop applying — flag this rather than auto-deleting the patch.
