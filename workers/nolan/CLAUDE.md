# nolan

Cloudflare Worker that renders short video clips frame-by-frame via WASM, fanning the work out through a Workflow + Queue and storing PNG frames in R2.

## Heads-up

- The `src/` tree is missing from this working copy — only `dist/`, `.wrangler/`, and `node_modules/` are present. Restore the source before editing. Background captured in [plans/architecture.md](./plans/architecture.md) and [plans/roadmap.md](./plans/roadmap.md).
- Bindings are non-trivial: `RENDER_WORKFLOW` (Workflow), `RENDER_QUEUE` (Queue producer + consumer), `FRAMES_BUCKET` (R2). Don't rename without updating the workflow/queue handler together.
- WASM must be instantiated from a pre-compiled module import — runtime `WebAssembly.Module(bytes)` is blocked in the dev sandbox.

## Plans

- [Architecture](./plans/architecture.md)
- [Roadmap](./plans/roadmap.md)
- [Testing](./plans/testing.md)
- [Decisions](./plans/decisions.md)
