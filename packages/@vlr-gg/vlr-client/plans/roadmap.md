# Roadmap

## Now

- Stable. No active work — feeds `workers/valor` as-is.

## Next

- Nothing scheduled.

## Later

- Expand route coverage (teams, players, rankings) as `workers/valor` needs them.
- Consider exposing a typed `region` / `tier` enum re-export from the default entry so consumers do not have to import from `/constants` for type-only use.

## Open Questions

- Should the client own rate limiting / backoff, or stay dumb and leave it to consumers? (2026-07-19: stayed dumb — `workers/valor` now honours `Retry-After` in its poll loop, and workflow-step retries cover backoff. Revisit only if a second consumer duplicates that logic.)
- Is there value in a parsed-response variant, or does keeping `vlr-client` raw + `@vlr-gg/parser` separate remain the right split?
