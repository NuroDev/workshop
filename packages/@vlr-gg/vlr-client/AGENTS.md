# VLR.gg client package

- Keep this package transport-only. Parsing belongs in `@vlr-gg/parser`; orchestration belongs in `@workers/valor`.
- Routes return raw `Response` objects, so callers must check `ok` or `status`.
- Update both `constants.ts` and `router.ts` types when adding friendly region or tier values.
- Interpolate path parameters into URLs and encode all other inputs as query parameters.
- Run `pnpm --filter @vlr-gg/vlr-client build`, `typecheck`, and `test` after changes.
