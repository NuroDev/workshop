# Roadmap

## Now

- Nothing in flight; PoC umbrella shipped.

## Next

- Documentation-grade README once the API stabilises past PoC.

## Later

- Declarative resources: declare a resource (KV, D1, queue, ...) in user code and use it directly, with nanoflare deriving workerd services, bindings, and types instead of a config file declaring them up front.
- Zero-config: `nanoflare dev` in any worker project with nothing but an entry file (entry detection already works; resources and compat metadata should follow).
- Vite integration (environment/plugin) so nanoflare can power framework dev servers.

## Open questions

- Publish to npm eventually, or keep workshop-internal? Names are unclaimed as of 2026-07-25.
