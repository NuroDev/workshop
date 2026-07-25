# Testing

Vitest via `@cloudflare/vitest-pool-workers`, so tests execute in `workerd` with real KV and Workflow bindings. Upstream HTTP (BFI, Discord) is intercepted with MSW.

```sh
pnpm --filter @workers/odyssey-watch test
pnpm --filter @workers/odyssey-watch test:watch
```

## Layout

| File                                     | Covers                                                          |
| ---------------------------------------- | --------------------------------------------------------------- |
| `__tests__/lib/tnew.test.ts`             | Feed extraction, validation, challenge detection, request shape |
| `__tests__/lib/availability.test.ts`     | The seat-count rule and the newly-available diff                |
| `__tests__/lib/discord.test.ts`          | Webhook payload: mention, pluralisation, embed lines, capping   |
| `__tests__/workflows/seat-watch.test.ts` | End-to-end runs against real KV + Workflow bindings             |

Tests use **relative imports** (`../../src/lib/tnew`); the `~` alias is configured for the worker's own build, not for the test tsconfig.

## The listing fixture

`__tests__/fixtures/listing.ts` builds a page whose inline `articleContext` mirrors the live one. Its structure was taken from a live capture of the BFI page, which is why several details look oddly specific:

- `SEARCH_NAMES` is the **full 98-column header row, verbatim from the live page** (last column unnamed). The parser looks fields up by name precisely so that this ordering is not load-bearing — but the fixture keeps it real so the tests exercise the actual layout.
- `searchHeaders` precedes `searchNames`, as upstream, so the parser has to pick the right one of two adjacent arrays.
- `PERFORMANCES` covers all four availability codes seen in production: `S`/`0` sold out, `U`/`-1` unresolved, `L`/`84` limited, `G`/`288` good. The ids and the `additional_info` link shape are real.
- `multifilter1` / `multifilter2` are emitted as nested arrays (`[]`, `["1","2"]`), matching upstream.
- `CONTEXT_TAIL` reproduces the properties that follow `searchResults` upstream. It is not decoration: `searchCalendarFilters` holds nested arrays **and a trailing comma**, so a scanner that overran the results block would land in it, and `no_results_message` contains `\'` — a JavaScript escape that is _not_ valid JSON, which is why the parser extracts only the two arrays rather than the whole object.
- `buildListingHtml(performances)` takes an arbitrary set, so a test can construct 25 screenings to exercise the description cap.
- `CHALLENGE_HTML` is Cloudflare's `Just a moment…` interstitial.

Four parser tests defend the properties that matter most:

- **Name-indexed reads** — a column is prepended to `searchNames` _and_ to every row; a positional parser would report the wrong seat counts, a name-indexed one is unaffected.
- **Brackets inside strings** — a test rewrites `keywords` to `]] [[`, **deliberately unbalanced**. A _balanced_ pair proves nothing: it leaves the net depth unchanged, so the scanner terminates in the right place either way. This was caught by mutating `extractArrayLiteral` to stop tracking string literals and finding the suite still green; the unbalanced version fails it.
- **Stopping at the right bracket** — parsing the fixture with `CONTEXT_TAIL` present must still yield exactly the fixture's performances.
- **Trailing comma** — the feed is generated JavaScript, not strict JSON, so `parseArrayLiteral` tolerates `,]`.
- **Commas inside strings** — a value ending `, ]` must round-trip unchanged. This one asserts on the parsed **value**, not merely that parsing succeeded: a blanket trailing-comma strip produces valid JSON either way, so a success-only assertion passes under the bug. (It did, until the assertion was tightened.)
- **Non-numeric seat counts** — `''`, `' '` and `'lots'` must fail validation rather than coerce to `0`, which would read as "sold out".

`fetchPerformances` covers the challenge at **403, 503 and 200**. The non-2xx cases are the point: `safeFetch`'s default `acceptStatus` rejects them before the body is read, so an earlier 200-only test passed while the real 403 path silently produced a generic HTTP error. The workflow-level challenge test serves 403 for the same reason.

Fixes in this area were mutation-checked by reverting each one and confirming exactly the intended test failed.

## Bindings

`vitest.config.ts` provides `DISCORD_MENTION`, `DISCORD_WEBHOOK_URL` and the `SEAT_STATE` KV namespace through Miniflare. `process.env.DISCORD_WEBHOOK_URL` is also seeded, purely to silence the config loader's warning about a required secret being absent — the worker itself reads the Miniflare binding.

## Workflow tests

Each run goes through `introspectWorkflowInstance`:

- `runWorkflow(id, status)` calls **`disableRetryDelays()`** before creating the instance. Without it, the two failure-path tests wait out real retry backoff and time out; with it, all attempts still execute, just instantly (the suite drops from ~12s to ~2s).
- `AVAILABLE_KEY` is deleted in `beforeEach`, so runs do not inherit each other's snapshot. Multi-run tests reuse the namespace deliberately, driving distinct instance ids (`run-seed` → `run-again`) to assert the diffing across runs.

Covered behaviours: first-run announcement, silence when the whole run is sold out, no re-announcement of unchanged seats, **re-announcement after a sell-out and reopen**, a newly on-sale date, and — for both failure modes (Discord rejecting, listing challenged) — that the run errors with KV left untouched so the next run retries.
