# Roadmap

## Now

- Nothing in flight; PoC request logger shipped.

## Next

- Pretty error pages for uncaught exceptions in the user worker (catch, render, log the stack).

## Later

- Author the worker as real TypeScript compiled at package build time (rolldown entry emitting a string export) once it outgrows a constant.
- Sibling worker packages for future components (`@nanoflare/worker-kv`, `@nanoflare/worker-cache`, ...) following this package's pattern, mirroring Miniflare's internal workers.

## Open questions

- Should request logs become structured events on the control path (fd or binding) instead of parsed stdout lines?
