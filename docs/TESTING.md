# Testing

How tests are organized and run. Tests import from `vite-plus/test`, which is Vitest.

## Where tests live

Each workspace keeps its tests in `__tests__`, in files that end in `.test.ts`. A test file mirrors the path of the source file that it tests: `src/lib/digest.ts` is tested by `__tests__/lib/digest.test.ts`.

Support code sits beside the tests.

- `__tests__/env.d.ts` declares the bindings that only the tests have.
- `__tests__/fixtures/*.fixture.ts` holds static data.
- `__tests__/helpers/` holds shared functions.
- `__tests__/mocks/*.mock.ts` holds network mocks.
- `__tests__/setup.ts` runs before the test files, when the workspace lists it in `setupFiles`.

Import support code through the `#/tests/*` alias.

The root [`vite.config.ts`](../vite.config.ts) makes every folder that has a `__tests__` folder a test project. A new workspace needs no registration. A repository test fails a workspace that has no tests.

## Three ways a test runs

A workspace's `vite.config.ts` decides how its tests run.

**In Node.** `@nurodev/workspace` has no Workers code, so its tests run in plain Node.

**Inside the Workers runtime.** `@nurodev/workers-utils`, `@nurodev/durable-discord-presence`, `@workers/cf-careers-forwarder`, and `@workers/syno-registry` load `cloudflareTest` from `@cloudflare/vitest-plugin`. The tests import source files and run inside the runtime, with real bindings from Miniflare. A Worker passes `config: true`, so the plugin reads its `cloudflare.config.ts`. A package has no Worker of its own, so it declares its bindings under `miniflare`, and may serve a test entrypoint from `__tests__/worker.ts`.

**Against the built Worker.** `@workers/pds` and `@workers/discord-presence` only host code from a package. Their tests start the built Worker with `createTestServer` from `@cloudflare/test-server` and send it HTTP requests. `task:test` of these Workers depends on `task:build`. The tests import no source, so a test run that picks tests by changed imports, such as `vp test run --sinceLastRun`, does not see them.

Use the second way for a Worker with code of its own, and the third for a Worker that only re-exports.

## Network mocks

A test never reaches the network. `__tests__/mocks/server.mock.ts` creates one [MSW](https://mswjs.io/) server with `setupNetwork` from `@msw/cloudflare`. `__tests__/setup.ts` enables the server before the tests, resets its handlers after each test, and disables it at the end. A mock file exports a function that registers handlers for one upstream, such as `mockGreenhouse(listings)`.

## Writing a test

The lint preset has a block of rules for `__tests__`. [`oxlint.ts`](../packages/@nurodev/workspace/src/vite-plus/oxlint.ts) holds the complete list.

- Take `expect` from the test context, as `it('...', ({ expect }) => {})`.
- Write each case of `it.for` as an object with named properties, and name the properties in the title, as `'rejects $method $path'`.
- Call a Hono app through `testClient` from `hono/testing`.
- A test may `throw`, call `fetch`, and call `JSON.parse`. The `Result` rules are off in tests.
- Assert what a caller can observe: a response, a returned `Result`, a stored value.

Every workspace sets `isolate: false`, so the test files of a project share one module graph. Reset shared state in `afterEach`.

## Coverage

[`coverage.ts`](../packages/@nurodev/workspace/src/vite-plus/coverage.ts) requires 100% of statements, branches, functions, and lines in `src`. `pnpm test:coverage` holds every workspace combined to the threshold, and CI runs it. `vp.test()` gives each workspace the same threshold for its own `task:test:coverage`.

## Commands

```bash
pnpm test                                     # build every Worker, then run every test project
pnpm test:coverage                            # the same, held to the coverage threshold
pnpm exec vp test run path/to/file.test.ts    # one test file
pnpm exec vp test run -t 'name pattern'       # tests by name
pnpm exec vp test run --project @workers/pds  # one project, named after its package.json
```

[`AGENTS.md`](../AGENTS.md#feedback-loop) has the loop to run after each edit.
