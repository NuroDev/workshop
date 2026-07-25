# API

## What it parses

`@vlr-gg/parser` is an HTML scraping library that turns saved VLR.gg (Valorant esports) page bodies into structured TypeScript data. It uses `htmlparser2` + `domhandler` for DOM parsing with a tiny custom selector engine (`tag.class#id[attr="val"]`, no descendant combinators). All parser functions return `Result<T, Error>` from `better-result` and never throw.

## Exports

### `@vlr-gg/parser` (`src/index.ts`)

- `parseEvent(html, eventId, slug?)` — Event detail page: title, status, dates, prize pool, region, series/stages, logo.
- `parseEvents(html)` — Event list page → array of event summaries.
- `parseMatch(html, matchId, slug?)` — Match detail page: header (teams with scores + `tag` shorts, status, event info, patch, schedule), `vetoes` (structured map pick/ban/remains actions), per-map results (scores, half-side breakdowns, overtime, `rounds` with per-round winner/side/win-method/running score), per-player stats (ACS, K/D/A, KAST, ADR), and `streams` (server-rendered stream links — name + url). Streams collapsed behind "MORE STREAMS" are JS-hydrated and not visible to the parser.
- `parseMatches(html)` — Match list/results page → array of match summaries, each carrying a `winningTeam` key (`'team1' | 'team2' | null`, from the `mod-winner` class on completed rows).

DOM utilities (`querySelector`, `parseHtml`, etc.) and shared helpers (`normalizeUrl`, `parseVlrTimestamp`, `parseEventStatus`, `parseMatchStatus`, `parseEventDateRange`, `parseEventPrize`, `extractRegionFromFlag`) are intentionally **internal**.

### `@vlr-gg/parser/types` (`src/types.ts`)

Barrel re-export of the per-domain type modules in `src/types/`:

- `event` — `ParsedEvent`, `ParsedEventSeries`, `ParsedEventStage`, `EventStatus`
- `events` — `ParsedEventSummary`, `EventDateRange`
- `match` — `ParsedMatch`, `ParsedMatchMap`, `ParsedMatchStream`, `ParsedPlayerStats`, `MatchStatus` (now including the terminal `forfeited` / `cancelled` states), `MatchVetoAction`, `ParsedMapRound`, `RoundWinMethod`
- `matches` — `ParsedMatchSummary`
- `team` — `ParsedTeam`

Separate entry so consumers can import types without pulling in the parser code.

## Intended consumers

- **`workers/valor`** — the only current consumer. Uses `parseMatch`, `parseMatches`, `parseEvents` for the hourly cron + `MatchTrackerWorkflow`, and imports `ParsedMatch` / `MatchStatus` types via `@vlr-gg/parser/types`.
- **`@vlr-gg/vlr-client`** — provides the `BASE_URL` constant the parser uses for URL normalization, but does not itself consume the parser.

## Usage example

From `workers/valor/src/utils/matches.ts`:

```ts
import { parseEvents, parseMatches } from '@vlr-gg/parser';
import { client } from '@vlr-gg/vlr-client';

const response = await client('/events', { tier: 'vct' });
const html = await response.text();
const result = parseEvents(html);
if (result.isErr()) throw result.error;
```

## Build output

`tsdown` with `dts: true`, ESM only:

- `dist/index.mjs` + `dist/index.d.mts` — main entry
- `dist/types/index.mjs` + `dist/types/index.d.mts` — `/types` entry

Configured in `tsdown.config.ts`; cleans `dist/` on non-watch builds.
