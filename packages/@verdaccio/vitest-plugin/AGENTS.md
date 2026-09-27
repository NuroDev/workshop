# Vitest registry plugin

- Use Verdaccio's public `runServer` API and an offline, temporary store.
- Keep registry lifecycle explicit through `listen()` and `close()`; clean up its server and files.
- Verify changes with real npm commands against the local registry.
- Run the package build, typecheck, and tests, plus the repository-wide checks.
