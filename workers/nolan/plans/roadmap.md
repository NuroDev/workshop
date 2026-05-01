# Roadmap

## Now

- _(none captured yet)_

## Next

- _(none captured yet)_

## Later

- _(none captured yet)_

## Open questions

- The worker's `src/` directory is missing from the working copy — only `dist/`, `.wrangler/`, and `node_modules/` exist. Is the source intentionally untracked here, lives in another branch, or got cleaned by mistake?
- The `packages/@nolan/wasm` workspace is referenced by a `node_modules/@nolan/wasm` symlink but the actual package directory is not present in `packages/`. Where does the WASM source live and how is it built?
- `package.json` and `wrangler.jsonc` are absent from the worker root — only the cached build copy at `dist/nolan/wrangler.json` is available. Need the canonical config restored.
- No tests exist yet (`__tests__/`, `vitest.config.ts` not found). What's the desired test strategy for the WASM renderer + queue consumer?
- Workflow assumes a fixed clip (30 fps × 15 s = 450 frames). Should clip parameters become workflow input?
- No video assembly step — frames land in R2 but nothing stitches them. Is encoding handled elsewhere or out of scope?
