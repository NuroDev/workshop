# Roadmap

## Now

- `cf.worker` shipped, proven to run in real workerd.

## Next

- Teach `serve()` and the CLI to consume a declared worker directly, so
  `name`/`compatibilityDate`/`bindings` come from the module instead of being
  repeated at the call site.
- More resources on `cf`: `kv`, `r2`, `d1`, `queue`, each pairing a
  declaration with a backing local simulator.

## Later

- Handlers beyond `fetch` (`scheduled`, `queue`, `tail`).
- Typed `env` inferred from the declared bindings.
- Derive deploy-time artifacts from the same declaration.

## Open questions

- Should `worker()` validate `name` against workerd's service-name rules at
  declaration time, or leave it to config generation?
