# @nurodev/workers-utils

Read [`README.md`](./README.md) before you change an export. Workers and other packages here depend on this one, so finish with the root `pnpm test`.

- Each utility is its own subpath, and the root export stays empty. For a new one, add an `entry` in `vite.config.ts`, run `pnpm build` to write the `exports`, and add a README section.
- `queues` is the only export that may import `cloudflare:workers`. The others also run outside the Workers runtime.
