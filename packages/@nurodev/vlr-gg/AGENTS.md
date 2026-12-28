# @nurodev/vlr-gg

Read [`README.md`](./README.md) before you change a hook, the timing, or the public API.

- After you change a parser, also run the live test in [Testing](./README.md#testing). The other tests read saved pages, so they pass even when the site has changed.
- A match run can last for days, so a deploy can land in the middle of one. Step names in `src/workflows/valorant.workflow.ts` are cache keys: rename one, and a run in progress repeats that step and its hook.
- `workers/valor` extends this Workflow. Run its tests too.
