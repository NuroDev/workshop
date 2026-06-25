# Testing — `workers/ezpz-works`

There is no unit-test suite yet. Verification is type-checking, build, and a
manual dev smoke test (page render + form round-trip).

## Type-check & build

```bash
pnpm --filter @workers/ezpz-works check   # astro check (0 errors expected)
pnpm build:ezpz-works                      # astro build → ./dist
```

`astro check` validates the `.astro` components, the `ezpz` plugin types, and the
`seed/seed.json` import in `index.astro`.

## Dev smoke test

```bash
pnpm --filter @workers/ezpz-works dev      # localhost:4321 (managed background)
```

Then:

1. `GET /` returns 200 and renders the four blocks — hero ("Your garden, sorted
   properly."), the forest trust strip, the "Four things, done well" services
   grid, and the "Get a free quote" form section (`id="quote"`).
2. `POST /_emdash/api/plugins/ezpz/quote` with a valid JSON body returns
   `{ data: { ok: true, id } }` (200). A body missing `name`/`phone` returns a
   `VALIDATION_ERROR` (400).
3. The submission appears in the `_plugin_storage` table
   (`plugin_id='ezpz'`, `collection='quote_requests'`) in the local D1 at
   `.wrangler/state/v3/d1/.../*.sqlite`.
4. `GET /_emdash/admin` redirects (302) to the first-run setup wizard.

## Why no Workers-pool Vitest

Like the other Astro workers in this repo, EmDash's integration injects
build-time virtual imports that `@cloudflare/vitest-pool-workers` can't resolve.
If tests are added later, scope them to plain `.ts` units (e.g. the plugin's
`QuoteRequestSchema`) run in the Node pool.

## Lint / format

Run from the repo root: `pnpm check` (oxfmt + oxlint). The generated
`emdash-env.d.ts` is excluded from both. Block Kit field descriptors keep
`type` first (EmDash idiom) and surface non-blocking `sort-keys` warnings.
