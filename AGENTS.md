# AGENTS.md

pnpm + [Vite+](https://viteplus.dev/) (`vp`) monorepo for Cloudflare Workers and shared TypeScript packages. `pnpm check` and `pnpm test` enforce this repo's conventions. Run both before finishing.

Read the page in [`docs/`](./docs) that matches the task.

- [`ARCHITECTURE.md`](./docs/ARCHITECTURE.md): what each workspace is, and how tasks, builds, Workers, and releases fit together.
- [`CONVENTIONS.md`](./docs/CONVENTIONS.md): how code is written here, and which check enforces each convention. Read it before you write code.
- [`TESTING.md`](./docs/TESTING.md): how tests are organized, mocked, and run.
- [`DEVELOPMENT.md`](./docs/DEVELOPMENT.md): the steps to add a dependency, a package, a Worker, or a lint rule.

When a mistake repeats, add a check as [`CONVENTIONS.md`](./docs/CONVENTIONS.md#add-a-check-when-a-mistake-repeats) describes, not a sentence here.

## Feedback loop

- `vp install` installs dependencies. `vpr <script>` runs a root script, such as `vpr typecheck`.
- After each edit, run `vp check --fix` (format, lint, and type-aware lint), then `vp test run --sinceLastRun` (experimental). It reruns the tests whose imports changed and the tests that failed last time.
- `--sinceLastRun` cannot see the tests in `workers/pds` and `workers/discord-presence`, which load the built Worker. When it prints `No changed files found`, or the edit touches config, dependencies, or a package a Worker bundles, run `vp test run` or `pnpm test`.
- Use `vp test run --lastFailed` only to retry known failures, never to pick tests after a new edit.
- Before finishing, run `pnpm check` and `pnpm test`. `pnpm test` builds the Workers, then runs every test.
- To find why a cached task missed, run `vp run --dry-run --json <task>`, such as `workspace:test`.
