# Roadmap

## Now

- Nothing in flight; PoC runtime shipped.

## Next

- Binding types beyond service bindings (plain-text vars, JSON, KV/R2/D1-backed services) in `generateWorkerdConfig`.
- Inspector support (`--inspector-addr`) surfaced through `WorkerdRuntimeOptions`.

## Later

- Structured log capture (workerd `logging` config + LogTape integration) instead of raw line callbacks.
- Sockets beyond one HTTP socket (HTTPS, multiple sockets).
- In-place reload research: workerd has no reload API today, but a `--socket-fd` handoff could keep the listener open across restarts.

## Open questions

- Should very large bundles switch from inlined `esModule` strings to `embed` + a state directory? Inline is simpler and Miniflare inlines too, so only revisit if config parse time shows up in profiles.
