# Roadmap

## Now

- Nothing in flight; PoC `dev` command shipped.

## Next

- `nanoflare.config.ts` support (load via dynamic import, merge with flags; schema lives in `@nanoflare/config`).
- Keep-alive proxy or `--socket-fd` handoff so in-flight requests survive hot reloads (today a reload SIGKILLs workerd; unchanged bundles already skip the restart).

## Later

- Extract bundling into `@nanoflare/bundler` once a second consumer exists (e.g. `nanoflare build`); consider a Vite plugin on top.
- `nanoflare build` / `nanoflare deploy` commands.
- LogTape-based structured logging behind the `DevServerEvent` seam.
- Bindings passthrough (vars, KV, ...) once the runtime supports more binding types.

## Open questions

- Should the dev server expose an HMR channel to the browser (websocket) or stay a pure restart model?
