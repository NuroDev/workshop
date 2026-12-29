# @workers/site

This Worker only picks a design and forwards the request to it. Change a page in the Worker of its design, such as [`workers/site-classic`](../site-classic/AGENTS.md).

Read [`README.md`](./README.md) before you change a route or add a design.

- `src/designs.ts` is the only place that names the designs and the folder of their assets. Import from it instead of writing `/_design/` in a config.
- The tests start the built Workers. Run them with `pnpm test`, which builds all three first.
