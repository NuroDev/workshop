# @workers/site

This Worker only picks a design and forwards the request to it. Change a page in the Worker of its design, such as [`workers/site-classic`](../site-classic/AGENTS.md).

Read [`README.md`](./README.md) before you change a route or add a design.

- `src/designs.ts` names the designs and the folder of their assets. A design repeats that folder in its `build.assets`, and `__tests__/site.test.ts` fails when the two differ.
- The tests start the built Workers. Run them with `pnpm test`, which builds all three first.
