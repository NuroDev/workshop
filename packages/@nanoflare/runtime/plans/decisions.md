# Decisions

## 2026-07-25 — Text-format capnp config in a temp file, not binary over stdin

**Context**: Miniflare serializes a binary capnp message with `capnp-ts` and pipes it to `workerd serve --binary -`. workerd rejects _text_ config on stdin (verified: "Reading config from stdin is only allowed with --binary").

**Decision**: Generate workerd's text config format with a small string builder and write it to a `mkdtemp` directory, passing the path to `workerd serve`. No capnp serializer dependency.

**Consequences**: The generated config is human-readable (debuggable with `cat`), the dependency tree stays tiny, and correctness rests on `escapeCapnpText` (covered by unit + end-to-end tests). The temp dir is cleaned on process exit.

## 2026-07-25 — Module code inlined as escaped strings, not `embed`

**Context**: capnp text configs can `embed` external files, but embed paths resolve relative to the config file, coupling the config location to the bundle location.

**Decision**: Inline module source into the config as escaped text literals.

**Consequences**: Config generation is pure (`string` in, `string` out) and trivially testable; no path coupling. Large bundles grow the config file linearly, which matches what Miniflare does in binary form.

## 2026-07-25 — Readiness via `--control-fd=3`, single-shot runtime

**Context**: The dev server needs to know when (and on which port) workerd is listening, and needs deterministic restarts.

**Decision**: Spawn with an extra pipe at fd 3 and wait for the `listen` control message, racing against process exit (whose stderr is captured into `WorkerdStartupError` / `WorkerdAddressInUseError`). `WorkerdRuntime` is single-shot; hot reload is dispose-and-restart.

**Consequences**: Ephemeral ports (`address: localhost:0`) work first-class, startup failures carry workerd's own diagnostics, and there is exactly one readiness code path. A future in-place reload would be a new API, not a change to this one.
