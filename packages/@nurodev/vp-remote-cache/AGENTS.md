# @nurodev/vp-remote-cache

Read [`README.md`](./README.md) before you change who may read or upload, a migration, or the public API.

- An accepted upload can end up in a build that gets deployed. In `src/lib/github-token.ts` and `src/lib/write-policy.ts`, reject whatever you are unsure about, and add a test for each rejection.
- Check the cache token before anything else happens, and never log a token.
- The SQL and the triggers together protect publication and the quota. Do not change a statement on its own, and do not edit a migration that is already applied. Add a new one.
- Keep the name of a repository, a namespace, or a host out of `src` and `migrations`. The Worker that hosts the package registers its own namespace.
- The Vite+ client sets the wire format. Keep every byte, limit, and status that the tests pin, and do not edit `__tests__/fixtures/protocol.fixture.json`.
- To fail a request, return `fail(code)`. Add a code to the table in `src/lib/errors.ts` before you use it. Nothing else may choose a status.
- Unwrap each chunk of a `ByteStream`. A stream reports a failure as its last item, and does not throw.
- Wrap a platform call that can reject in `attempt`, then pass it to `deadline.run`.
- Declare a `Deadline`, an `Input`, or an admission slot with `using`, and `await` what depends on it before you return. A promise that you return without `await` outlives it.
- Do not make a request wait on a promise that another request created. Requests share only data, and each one waits with its own timer, as upstream does.
