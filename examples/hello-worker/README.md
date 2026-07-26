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

`pnpm test` runs the test suite **inside workerd** — the runtime the worker
actually ships to — rather than in Node. That is what the `nanoflareTest()`
plugin does:

```ts
import { nanoflareTest } from '@nanoflare/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [nanoflareTest()],
	test: { include: ['__tests__/**/*.test.ts'] },
});
```

Because the tests run in the runtime, they import the worker module and call
its handler directly instead of going over HTTP:

```ts
import worker from '../src/index';

const response = await worker.fetch(new Request('http://example.test/json'));
```

Tests import `describe`/`test` from `@vitest/runner` and assert by throwing:
`expect` is not wired up inside workerd yet. The suite runs as part of the
repo-wide `pnpm test`.
