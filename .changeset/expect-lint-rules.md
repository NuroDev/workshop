---
'@nurodev/workspace': minor
---

Add two lint rules for assertions, and turn them on in the Oxlint preset. `test/require-expect-matcher` requires each `expect()` to take a value and end in a called matcher. `test/require-throw-message` requires `toThrow()` and `toThrowError()` to say which error they expect. They replace `vitest/valid-expect` and `vitest/require-to-throw-message`, which never reported an `expect` that a test takes from its context.
