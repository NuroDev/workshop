# Roadmap

## Now

- Maintain the four `parse*` functions against current VLR.gg HTML.
- Drift-detection tests (`__tests__/drift/`) compare saved snapshots against live pages so selector breakage is caught early.

## Next

- Keep fixture HTML in `__tests__/fixtures/html/` fresh as VLR.gg ships UI changes.
- Expand player-stat coverage where the live page exposes new columns (e.g. agent picks, first-blood splits) the current parser drops.

## Later

- Optional: a thin `parseTeam` for team profile pages once a consumer needs roster/standings data.
- Optional: surface a tiny `selector`/`parseHtml` public API if a second consumer wants to extend parsing without a fork.
- Bump version off `0.0.0` and publish if anything outside the workspace ever needs it.

## Open questions

- Should `parseVlrTimestamp` move to `@vlr-gg/vlr-client` so the EST/EDT quirk lives next to the URL surface? Today it sits in `src/utils/shared.ts`.
- Do we want a `Result`-shaped public DOM API, or keep selectors strictly internal to discourage downstream coupling to VLR.gg's HTML?
- Drift tests are skipped offline — do they need to run on a scheduled CI cron to actually catch regressions?
- `parseMatch` only surfaces server-rendered streams; streams collapsed behind "MORE STREAMS (N)" are JS-hydrated. Reaching them would require a headless browser — out of scope unless a consumer needs the full list.
