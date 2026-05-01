---
name: new-worktree
description: Create a new git worktree for parallel work on a separate branch. Use when the user wants to spin up an isolated checkout (e.g. "make a worktree for X", "branch off in a worktree").
---

# New Worktree

Create a new git worktree as a **sibling** of the main repo at `../workshop-<branch-name>/` so a separate branch can be worked on without disturbing the primary checkout. Sibling layout (vs. nested under `.worktrees/`) is required so VSCode's Git tab picks each worktree up.

## Inputs

- **Branch name** — required. Ask the user if not provided. Use kebab-case.
- **Base branch** — defaults to `main`. Ask only if ambiguous.

## Steps

1. Run `git worktree list` to confirm the branch isn't already checked out elsewhere.
2. Create the worktree at `../workshop-<branch-name>` (sibling of the repo root):

    ```bash
    git worktree add -b <branch-name> ../workshop-<branch-name> <base-branch>
    ```

    If the branch already exists, drop `-b` so it's checked out instead of created.

3. Install dependencies in the new worktree:

    ```bash
    cd ../workshop-<branch-name> && bun install
    ```

4. Run an initial build to warm the Turborepo cache and surface any setup issues immediately:

    ```bash
    bun run build
    ```

5. Report the absolute path of the new worktree and the branch name so the user can `cd` into it.

## Notes

- Worktrees live as siblings of the repo (`../workshop-<branch-name>`), not nested inside it. Do not recreate a `.worktrees/` directory.
- Don't run `bun run dev`, `build`, or any long-running command in the new worktree unless asked.
- If `git worktree add` fails because the path already exists, stop and ask the user before removing anything — never auto-delete an existing worktree.
- To remove a worktree later, use `git worktree remove ../workshop-<branch-name>` (not `rm -rf`).
