# VLR.gg parser package

- Keep every public `parse*` function non-throwing and return `Result<T, Error>`.
- The custom selector supports only `tag.class#id[attr="val"]`; chain selector calls for nested lookups.
- Treat VLR's `data-utc-ts` as US Eastern time. Do not trust the attribute name as UTC.
- Keep DOM utilities internal; public exports are the four parsers and the `/types` entry point.
- Use saved HTML fixtures for tests and keep live drift tests skippable: they skip when offline or when `SKIP_VLR_DRIFT=true`.
- Run `pnpm --filter @vlr-gg/parser build`, `typecheck`, and `test` after changes.
