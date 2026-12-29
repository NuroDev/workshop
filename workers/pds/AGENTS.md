# @workers/pds

The live AT Protocol server of a real account. The code is [`@getcirrus/pds`](https://github.com/ascorbic/cirrus/tree/main/packages/pds), and this Worker only configures it.

- `DID` and `DATA_LOCATION` in `cloudflare.config.ts` are permanent. A change to either can cut the account off from its data.
- `pnpm pds` commands act on production unless you pass `--dev`. Ask before you run one without it.
- The tests start the built Worker. Run them with `pnpm test`, which builds it first.

Read [`README.md`](./README.md) for setup, secrets, and the `pds` commands. To change the hostname, follow [`renaming-the-pds.md`](./guides/renaming-the-pds.md). To move the account away, follow [`migrating-back-to-bluesky.md`](./guides/migrating-back-to-bluesky.md).
