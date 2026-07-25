# Decisions

## 2026-07-19 — Content-based header-note classification, positional scores, and richer match detail

**Context**: Studying the `valo-tui` Go project (a VLR.gg scraper for a terminal UI) surfaced several robustness gaps. (1) `parseMatch` read only the _first_ `div.match-header-vs-note` with exact-equality checks, but note order varies by state (completed: `["final", "Bo3"]`; upcoming: `[countdown, "Bo3"]`) and the countdown renders as a `<span class="match-header-vs-note mod-upcoming">`, invisible to the div-only selector. Forfeited/cancelled matches had no terminal state at all. (2) Completed-match scores were parsed from the winner/loser-classed spans and re-assigned to teams by comparing map-win counts — a heuristic that breaks on 0-map walkovers (both counts 0 ⇒ team1 always credited). Live validation (match 698891, where team2 won) confirmed the spans render in **team order** on every state, with winner/loser classes only marking which side won. (3) The match page exposes data we never extracted: the veto note (`div.match-header-note`), the per-map rounds strip (`div.vlr-rounds`, with `mod-win` squares, `mod-t`/`mod-ct` side classes, win-method icons, and a `title="4-2"` running score), and team shorts (rounds-strip header `.team` cells, `div.ovw-player-tag` fallback). All selectors were validated against live VLR pages post-redesign; upcoming pages pre-render _empty_ round grids inside `vm-stats-game` and carry stray `mod-win`s in the head-to-head section, so round parsing is scoped per game element and requires a `mod-win` square.
**Decision**: `classifyMatchNotes` collects every `.match-header-vs-note` (class-only selector, so divs _and_ spans) and classifies by substring with terminal states first: `forfeit` → `forfeited`, `cancel` → `cancelled`, `final`/`complet` → `completed`, `live` → `live`; `BoN` sets `bestOf`. "Postponed" is deliberately **not** terminal (the match keeps its ID and reschedules — staying `upcoming` lets pollers pick up the new time). `MatchStatus` gained `forfeited` and `cancelled`. Scores are now assigned positionally from the `sp-hide` spans on every state; the map-win reassignment heuristic is gone. New extractions: `ParsedMatch.vetoes` (`MatchVetoAction[]`), `ParsedMatchMap.rounds` (`ParsedMapRound[]` — winner, side, method, running score), `ParsedMatchTeam.tag`, and `ParsedMatchesItem.winningTeam` (`'team1' | 'team2' | null` from `mod-winner` on list rows — a single match-level key rather than per-team boolean flags, so there is one place to check who won) with a marked-winner ⇒ completed status fallback in `parseMatches`. Drift manifest extended to cover every new selector.
**Consequences**: Status detection no longer depends on note order, element tag, or exact strings, and consumers must handle two new terminal statuses (`workers/valor` updated in the same change). Walkover scores are correct. Round-level data enables live scoreboard features downstream. No live-state forfeit/cancel page could be captured for validation (none existed during implementation); those paths are covered by synthetic fixtures and substring matching that can only fire when the words appear.

## 2026-07-19 — Re-targeted `parseMatch` to VLR's div-based match stats grid

**Context**: VLR.gg replaced the match-page overview stats tables (`table.wf-table-inset.mod-overview` with `td.mod-player` / `td.mod-stat` / `td.mod-agents` cells) with a div grid: `div.ovw-table` > `div.ovw-row` (header rows carry `mod-head`) > `div.ovw-cell`. Each stat cell now carries a `data-col` attribute (`rating2`, `acs`, `kd-diff`, `kast`, `adr`, `hsp`, `fb`, `fd`, `fk-diff`), with K/D/A merged into one `mod-kda` cell holding `span.ovw-kda-stat[data-col]` spans. The same template rewrite also renamed the score spoiler wrapper from `div.js-spoiler` to `div.sp-hide` (+ `div.sp-alt` "vs." sibling), which the live-match score branch keyed on. Verified site-wide (old 2021 matches and current VCT pages both serve the new markup; a live match confirmed `sp-hide`). The drift test's live check caught the stats selectors (4 failures); the `sp-hide` rename was found while diffing the header.
**Decision**: `parseMapGame` now iterates `div.ovw-table` / `div.ovw-row` (skipping rows without a `div.ovw-cell.mod-player`), and `parsePlayerStatRow` looks stats up by `[data-col="…"]` instead of positional `td.mod-stat` indexing — the per-side `span.mod-both` value extraction is unchanged. Agents come from `div.ovw-agents`. The live-score branch reads `div.sp-hide`. Refreshed the drift manifest (`MATCH_DETAIL_SELECTORS`, including a new `div.sp-hide` check), the drift snapshot (raw re-capture), and the trimmed `match-detail.html` unit fixture; the fixture keeps the same data — including its hand-authored synthetic second-team row ("spidey", never part of the real match) — so `match-detail.test.ts` assertions are untouched.
**Consequences**: `data-col` lookup is markup-order-independent, so column reordering on VLR's side no longer silently shifts stats. The public API and parsed values are unchanged, so `workers/valor` needs no changes. `rating2` is now trivially addressable if a consumer ever wants player ratings.

## 2026-06-20 — Re-targeted `parseEvent` to VLR's redesigned event header

**Context**: VLR.gg redesigned the event detail header. The old classes the parser keyed on (`h1.wf-title`, `h2.event-desc-subtitle`, `div.event-desc-item` → `.event-desc-item-label`/`.event-desc-item-value`, `div.event-desc-inner`) no longer exist on live pages; the drift test's live check caught it (`h1.wf-title` and `div.event-desc-item` returned 0).
**Decision**: Updated `parseEvent` selectors to the new markup — title `h1.event-header-main-title`, subtitle `h2.event-header-main-desc`, series breadcrumb `div.event-header-main-bc`, and meta (Dates/Prize/Region) as `getChildren(div.event-header-main-meta)` each holding a `div.label` + `div.value` pair. Logo (`div.event-header-thumb`) and stages (`a.wf-subnav-item`) were unchanged. Refreshed the drift manifest (`EVENT_DETAIL_SELECTORS`), the drift snapshot, and the trimmed `event-detail.html` unit fixture; the unit fixture keeps the same data so `event-detail.test.ts` assertions are untouched.
**Consequences**: Value formats (date range, `405,000 BRL ~ $67,091`, `i.flag` region) were unchanged, so the shared value-parsers needed no edits. Drift snapshots are now excluded from `oxfmt` (see below) since raw VLR captures are tag-soup the formatter can't parse.

## 2026-06-20 — Drift snapshots excluded from `oxfmt`

**Context**: Drift snapshots under `__tests__/fixtures/html/snapshots/` are verbatim captures of live VLR pages, used only for the offline selector-presence sanity check. The previously-committed snapshots happened to be browser-serialized (clean) HTML, but raw `curl` captures contain implied-end-tag soup (`<i>` flags, etc.) that `oxfmt`'s HTML parser rejects — blocking any refresh.
**Decision**: Added `**/fixtures/html/snapshots/**` to `ignorePatterns` in the root `.oxfmtrc.json`, alongside the other generated/vendored entries (`dist`, `node_modules`, …).
**Consequences**: Snapshots can be refreshed by dropping in a raw capture; formatting them was never meaningful. Hand-authored trimmed fixtures directly under `fixtures/html/` are still formatted.

## 2026-05-01 — Adopted plans/ structure

**Context**: Per the workshop-wide convention adopted on 2026-05-01.
**Decision**: This package uses the standard package plans set (api / roadmap / decisions).
**Consequences**: CLAUDE.md is now an index; detail lives here.

## Custom selector engine instead of a CSS selector library

**Context**: VLR.gg parsing only needs a small subset of CSS selector syntax.
**Decision**: `src/utils/dom.ts` implements its own `querySelector` / `querySelectorAll` supporting `tag.class1.class2#id[attr="val"]` only. No descendant combinators — nested queries chain `querySelector` calls.
**Consequences**: Zero dependency on `cheerio` / `css-select`; smaller bundle. Trade-off: contributors must know to chain calls instead of writing `'.a .b'`.

## Parsers return `Result`, never throw

**Context**: Consumers (the Valor worker) need to surface failures to a Workflow's retry mechanism, not catch exceptions.
**Decision**: All `parse*` functions return `Result<T, Error>` from `better-result`.
**Consequences**: Call sites must `.isErr()`-check. Errors compose cleanly with the rest of the worker's `Result`-based flow.

## Split `/types` entry point

**Context**: Some consumers (Discord embed builders, helpers) only need the parsed shapes, not the parser code.
**Decision**: `@vlr-gg/parser/types` is a separate `tsdown` entry that re-exports `src/types/`.
**Consequences**: Type-only imports stay zero-runtime. Adds a second entry to `tsdown.config.ts` to maintain.

## VLR's `data-utc-ts` is treated as US Eastern, not UTC

**Context**: The attribute is mislabeled by VLR.gg — values are actually Eastern time, not UTC.
**Decision**: `parseVlrTimestamp` (in `src/utils/shared.ts`) converts assuming EST/EDT and emits a true UTC ISO string.
**Consequences**: Don't "fix" the parser by trusting the attribute name. Documented in `workers/valor/CLAUDE.md` as well.

## Workspace dep on `@vlr-gg/vlr-client` for `BASE_URL` only

**Context**: URL normalization needs the VLR base URL.
**Decision**: Pull `BASE_URL` from `@vlr-gg/vlr-client` rather than redefining it.
**Consequences**: One workspace runtime dep. If `@vlr-gg/vlr-client` ever exports more constants the parser needs, they come from the same place.
