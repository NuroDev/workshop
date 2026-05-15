# Testing

Three layers, each with its own discipline.

## 1. Unit — pure extractors (`src/extract/*`)

Extractors take strings / buffers in and return `Result<Partial<Brand>>`.
They never touch the network. They're the bulk of the codebase and the
easiest thing to test exhaustively.

- Vitest, runs under the Cloudflare Workers pool (matches `foundation`).
- Fixtures live in `__tests__/fixtures/html/` as `<slug>.html` files
  captured from real sites and frozen in the repo. One fixture, one
  scenario — e.g. `og-only.html`, `manifest-with-icons.html`,
  `theme-color-meta.html`, `apple-touch-icon-precomposed.html`.
- Each extractor has its own test file under `__tests__/extract/`.
- Asserts target the **shape and presence** of extracted fields, not the
  full object — keeps tests stable against unrelated extractor changes.

## 2. Integration — fetchers + Workflow (`src/fetchers/`, `src/workflows/`)

These touch the network or Workflow runtime. Mock HTTP with
`miniflare`'s `fetch` interceptor (workshop convention); avoid raw `nock`.

- `__tests__/fetchers/` — robots.txt parsing, redirect handling, size
  caps, per-origin rate limit token bucket. Drive with fake `Response`s.
- `__tests__/workflows/` — drive the `ExtractBrandWorkflow` with
  Workflows' test harness (once available; until then, fall back to
  invoking the step functions directly and asserting Workflow-bound
  side effects on a Miniflare D1/R2/KV.
- **No live network.** Anything that would hit the public internet in CI
  is forbidden. The golden set (below) is the exception, and it runs
  out-of-CI.

## 3. Golden set — quality benchmark

A fixed list of ~30 domains in `__tests__/golden/domains.json`, tagged
by category. A `bun run test:golden` script (not part of `bun run test`)
hits the live worker against each domain and compares the response to a
checked-in snapshot at `__tests__/golden/snapshots/<domain>.json`.

- Run manually before any release.
- Failures aren't auto-failures — they prompt human review. Brands
  legitimately change; the snapshot updates with `--update`.
- The golden set is also where we benchmark against Brandfetch / Logo.dev
  in spreadsheets — same 30 domains, side-by-side.

## What we explicitly don't test

- **End-to-end Browser Rendering against real sites in CI.** Too flaky,
  too slow, too expensive. Render path is exercised only against
  recorded HTML/screenshot fixtures.
- **Visual logo quality.** We assert that a logo is `image/png` of
  expected dimensions; we do not assert pixel similarity to a reference.

## Coverage target

80% statement coverage workshop-wide. The extractor layer should aim
higher — 95%+ — because it's pure and the bugs are subtle.

## Conventions

- Test file location: `__tests__/` mirroring `src/`.
- Test file naming: `*.test.ts`.
- Fixtures: `__tests__/fixtures/<type>/<slug>.<ext>`. Do not generate or
  download fixtures at test time.
- One assertion concept per `test`. Multiple `expect`s are fine; multiple
  scenarios are not.
- `testClient` from `hono/testing` for HTTP route tests (workshop
  convention).
