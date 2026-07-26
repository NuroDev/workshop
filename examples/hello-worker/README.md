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

`pnpm test` runs two suites, because a Vitest project gets exactly one pool:

| Suite                         | Config                     | Where it runs                                                                         |
| ----------------------------- | -------------------------- | ------------------------------------------------------------------------------------- |
| `__tests__/*.test.ts`         | `vitest.config.ts`         | **Node** — starts the dev server on an ephemeral port and drives the worker over HTTP |
| `__tests__/workerd/*.test.ts` | `vitest.workerd.config.ts` | **Inside workerd** — imports the worker module and calls its handler directly         |

The second is what the `nanoflareTest()` plugin enables:

```ts
import { nanoflareTest } from '@nanoflare/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [nanoflareTest()],
	test: { include: ['__tests__/workerd/**/*.test.ts'] },
});
```

Tests there import `describe`/`test` from `@vitest/runner` and assert by throwing: `expect` is not wired up inside workerd yet. Both suites run as part of the repo-wide `pnpm test`.
