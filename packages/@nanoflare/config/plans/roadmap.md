# Roadmap

## Now

- Nothing in flight; PoC schema shipped.

## Next

- `nanoflare.config.ts` file loading (Node 24 type stripping makes a plain dynamic import feasible) plus a `defineConfig` helper.

## Later

- Declarative resource definitions (KV, R2, D1, Durable Objects, ...) in the schema, feeding generated workerd services and bindings.
- Zero-config heuristics beyond entry detection (e.g. reading `wrangler.jsonc` when present).

## Open questions

- Should resources be declared in config or inline in user code (import-and-use)? The long-term goal is the latter; the schema may become derived output rather than user input.
