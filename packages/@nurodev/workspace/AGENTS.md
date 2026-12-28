# @nurodev/workspace

Read [`README.md`](./README.md) before you change a helper, a preset, or the `forge` CLI. Every workspace runs on this source without a build, so finish with the root `pnpm check` and `pnpm test`.

To add a lint rule:

1. Write it in `src/oxlint/rules`, with its test at the same path under `__tests__/oxlint/rules`.
2. Register it in `src/oxlint/plugin.ts`, under its path.
3. Turn it on in `src/vite-plus/oxlint.ts`. No test catches a rule that is registered but off.
4. Fix what it reports across the repository in the same change.
