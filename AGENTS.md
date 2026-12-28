# AGENTS.md

pnpm + [Vite+](https://viteplus.dev/) (`vp`) monorepo for Cloudflare Workers and shared TypeScript packages. `pnpm check` and `pnpm test` enforce this repo's conventions. Run both before finishing.

The code is the source of truth. [`docs/`](./docs) holds only what the code cannot tell you.

- [`ARCHITECTURE.md`](./docs/ARCHITECTURE.md): the ideas behind the task model, the package exports, the Workers setup, and releases.
- [`CONVENTIONS.md`](./docs/CONVENTIONS.md): where each check lives, and the conventions that no check enforces. Read it before you write code.

When a mistake repeats, add a check as [`CONVENTIONS.md`](./docs/CONVENTIONS.md#add-a-check-when-a-mistake-repeats) describes, not a sentence here.

## Feedback loop

- `vp install` installs dependencies. `vpr <script>` runs a root script, such as `vpr typecheck`.
- After each edit, run `vp check --fix` (format, lint, and type-aware lint), then `vp test run --sinceLastRun` (experimental). It reruns the tests whose imports changed and the tests that failed last time.
- `--sinceLastRun` cannot see the tests in `workers/pds` and `workers/discord-presence`, which load the built Worker. When it prints `No changed files found`, or the edit touches config, dependencies, or a package a Worker bundles, run `vp test run` or `pnpm test`.
- Use `vp test run --lastFailed` only to retry known failures, never to pick tests after a new edit.
- Before finishing, run `pnpm check` and `pnpm test`. `pnpm test` builds the Workers, then runs every test.
- To find why a cached task missed, run `vp run --dry-run --json <task>`, such as `workspace:test`.

## Handing off for review

Leave finished work uncommitted and ask for a human review. Commit only after the human approves. List each change separately, in this form:

- **Summary**: what changed, in one or two lines.
- **Commit message**: a suggested semantic commit message.
- **Files**: every file the change touches.
