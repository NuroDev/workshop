# hello-worker

The smallest possible [nanoflare](../../packages/nanoflare/) project: one worker module, no config file.

## Run it

From the repo root (once): `pnpm install` and `pnpm build`. Then:

```sh
cd examples/hello-worker
pnpm dev
```

`nanoflare dev` auto-detects `src/index.ts`, bundles it with Rolldown, and serves it with workerd:

```
[nanoflare] bundled in 4ms
[nanoflare] ready at http://localhost:8787/
```

Try it:

```sh
curl http://localhost:8787/nanoflare
# Hello from /nanoflare!

curl http://localhost:8787/json
# {"ok":true,"runtime":"workerd"}
```

Each request is logged by the dev server's entry worker (`GET /nanoflare 200 (1ms)`), and editing `src/index.ts` while `pnpm dev` runs hot-reloads the worker.

## Prove it

`pnpm test` starts the dev server programmatically (via nanoflare's API on an ephemeral port), fetches both routes, and asserts the responses. The same test runs as part of the repo-wide `pnpm test`.
