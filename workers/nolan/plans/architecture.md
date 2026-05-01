# Architecture

> Source files for this worker are not present in the working copy at the time of writing — only the built `dist/nolan/index.js` and resolved `dist/nolan/wrangler.json` are available. Details below are reverse-engineered from those artifacts and may need verification once `src/` is restored. See [roadmap.md](./roadmap.md) Open questions.

## What it does

`nolan` is a fan-out video frame renderer running on Cloudflare Workers. A POST kicks off a `FrameRenderWorkflow` (Workflows binding) which enqueues N frame-render jobs onto a Queue. The Queue consumer renders each frame via a per-isolate WASM module and writes the resulting PNG to R2. The workflow polls R2 until all frames are present, then returns the bundle metadata.

Defaults baked into the workflow:

- 30 fps
- 15 second clip → 450 total frames
- Enqueue batch size: 100
- Poll interval: 2 s, max 150 attempts

## Components

- **`FrameRenderWorkflow`** (`src/workflows/frame-render.workflow.ts`) — `WorkflowEntrypoint` subclass. `run()` enqueues frame jobs in batches then polls R2 for completion.
- **HTTP entry** (`src/index.ts` / virtual worker entry) — Hono app exposing two routes:
    - `POST /` — creates a workflow instance, returns `{ id, status, statusUrl }` with 202.
    - `GET /status/:id` — returns the current workflow status for an instance.
- **Queue consumer** — top-level `queue` handler on the default export. Pulls `{ frameIndex, prefix, totalFrames }` messages, calls `renderFrame()`, writes `frames/<instanceId>/frame-NNNN.png` into R2. Acks on success, retries on throw.
- **`renderFrame` / `getInstance`** (`src/lib/wasm-renderer.ts`) — Lazily instantiates the pre-compiled WASM module once per isolate (runtime `WebAssembly.Module(bytes)` is disallowed in the dev sandbox). Calls `generate_frame(hue)` and slices the static result buffer.
- **WASM module** — bundled as `dist/nolan/assets/lib-*.wasm`. Exports: `generate_frame`, `get_result_ptr`, `memory`. Source presumed to live under `packages/@nolan/wasm` (the symlink target is missing from the workspace at present).

## Request / data flow

```
client ──POST /──► Hono fetch handler
                      │
                      └──► RENDER_WORKFLOW.create() ──► FrameRenderWorkflow.run()
                                                            │
                                                            ├── step.do enqueue-frames
                                                            │     └──► RENDER_QUEUE.sendBatch (×N)
                                                            │
                                                            └── loop: step.do count-N + step.sleep wait-N
                                                                      └──► FRAMES_BUCKET.list(prefix)

queue consumer ◄── RENDER_QUEUE
       │
       ├── renderFrame(frameIndex, totalFrames) → PNG bytes (via WASM)
       └── FRAMES_BUCKET.put(frames/<instanceId>/frame-NNNN.png, bytes)
```

Status polling: `GET /status/:id` → `RENDER_WORKFLOW.get(id).status()`.

## Cloudflare bindings

From `dist/nolan/wrangler.json`:

| Binding           | Type                        | Resource                                           |
| ----------------- | --------------------------- | -------------------------------------------------- |
| `RENDER_WORKFLOW` | Workflow                    | `nolan-frame-render` (class `FrameRenderWorkflow`) |
| `RENDER_QUEUE`    | Queue (producer + consumer) | `nolan-render-queue`                               |
| `FRAMES_BUCKET`   | R2 bucket                   | `nolan-frames`                                     |

Queue consumer config: `max_batch_size: 10`, `max_batch_timeout: 1s`, `max_concurrency: 50`, `max_retries: 3`.

No KV, D1, Durable Objects, Vectorize, AI, Hyperdrive, services, or secrets store bindings.

## Compatibility & runtime config

- `compatibility_date`: `2026-04-03`
- `compatibility_flags`: `nodejs_compat`
- `observability.enabled`: true (logs enabled)
- `no_bundle: true` (Vite produces the bundle)
- JSX: `React.createElement` / `React.Fragment` (factory configured but no JSX components observed in the built output)

## External dependencies

- `hono` — HTTP routing (chained handlers in the entry).
- `cloudflare:workers` — `WorkflowEntrypoint`.
- `@cloudflare/vite-plugin` + `@cloudflare/worker-bundler` — build pipeline (Vite-driven).
- `@nolan/wasm` (workspace) — the frame-generating WASM module. _The package directory is not present in `packages/`; node_modules contains a dangling symlink._

## Environment variables

None — `wrangler.json` shows `vars: {}`, no secrets store, no `.dev.vars` template found.

## Key entry points (presumed paths)

- `src/index.ts` — Hono app + default export (fetch + queue handler) + `FrameRenderWorkflow` re-export.
- `src/workflows/frame-render.workflow.ts` — workflow definition.
- `src/lib/wasm-renderer.ts` — WASM glue (`getInstance`, `renderFrame`).
- `wrangler.jsonc` — worker config (referenced by the cached build at `/Users/nuro/Developer/web/workshop/workers/nolan/wrangler.jsonc`).
