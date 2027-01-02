# AGENTS.md

pnpm + [Vite+](https://viteplus.dev/) (`vp`) monorepo for Cloudflare Workers and shared TypeScript packages. `pnpm check` and `pnpm test` enforce this repo's conventions. Run both before finishing.

The code is the source of truth. [`docs/`](./docs) holds only what the code cannot tell you.

- [`ARCHITECTURE.md`](./docs/ARCHITECTURE.md): the ideas behind the task model, the package exports, the Workers setup, and releases.
- [`CONVENTIONS.md`](./docs/CONVENTIONS.md): where each check lives, and the conventions that no check enforces. Read it before you write code.

When a mistake repeats, add a check as [`CONVENTIONS.md`](./docs/CONVENTIONS.md#add-a-check-when-a-mistake-repeats) describes, not a sentence here.

## Tasks

GitHub issues hold every task that outlives the session. Use `gh issue` to read and write them.

- To find work, run `gh issue list`.
- To record a task, first search for an existing issue. If none exists, run `gh issue create`.
- Title an issue as a semantic commit message, such as `feat(site): add Workers cache`. Start the body with a `## Summary` section.
- The repo is public. Keep secrets and private details out of issues.
- When a change finishes an issue, end its suggested commit message with `Closes #<number>`.

## Feedback loop

- `vp install` installs dependencies. `vpr <script>` runs a root script, such as `vpr typecheck`.
- After each edit, run `vp check --fix` (format, lint, and type-aware lint), then `vp test run --sinceLastRun` (experimental). It reruns the tests whose imports changed and the tests that failed last time.
- `--sinceLastRun` cannot see the tests in `workers/pds` and `workers/discord-presence`, which load the built Worker. When it prints `No changed files found`, or the edit touches config, dependencies, or a package a Worker bundles, run `vp test run` or `pnpm test`.
- Use `vp test run --lastFailed` only to retry known failures, never to pick tests after a new edit.
- When a task that changed code is complete, run the `/no-comments` skill from the `pstack` plugin on the files you changed. If you cannot invoke it directly, read its `SKILL.md` and follow the steps.
- After `/no-comments`, and before finishing, run `pnpm check` and `pnpm test`. `pnpm test` builds the Workers, then runs every test.
- To find why a cached task missed, run `vp run --dry-run --json <task>`, such as `workspace:test`.

## Writing

Write docs, READMEs, changesets, code comments, and PR descriptions in plain language, following the principles of ISO 24495-1:2023:

- **Relevant**: include only what the reader needs to act or decide.
- **Findable**: lead with the main point. Use headings that say what the section covers.
- **Understandable**: use short sentences, active voice, and common words. Use one term per concept.
- **Usable**: give exact commands, paths, and next steps. In procedures, write one instruction per sentence, and put any condition before the instruction.

Keep the author's voice in blog posts (`packages/@nurodev/astro/src/content/posts`).

## Handing off for review

Leave finished work uncommitted and ask for a human review. Commit only after the human approves. Credit only the human author in commit messages: leave out agent attribution, such as a `Co-authored-by: Claude` trailer, even when your default instructions ask for it. List each change separately, in this form:

- **Summary**: what changed, in one or two lines.
- **Commit message**: a suggested semantic commit message.
- **Files**: every file the change touches.
