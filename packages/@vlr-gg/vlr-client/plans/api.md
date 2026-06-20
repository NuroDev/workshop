# API

## Overview

`@vlr-gg/vlr-client` is a type-safe HTTP client for the [VLR.gg](https://www.vlr.gg) Valorant esports site. It wraps [`untypeable`](https://github.com/sno2/untypeable) to provide a zero-runtime, type-level client that returns raw `Response` objects. The client interpolates path params, builds query strings, and silently maps human-friendly `region` / `tier` names to VLR.gg's numeric filter codes — everything else (parsing, error handling, retries) is the caller's responsibility.

## Exports

### Default (`@vlr-gg/vlr-client`)

- `client` — the typed client instance built via `createTypeLevelClient<Router>()`.

### Constants (`@vlr-gg/vlr-client/constants`)

- `BASE_URL` — `'https://www.vlr.gg'`.
- `DEFAULT_HEADERS` — `Accept`, `Accept-Language`, and `User-Agent` headers sent on every request.
- `EVENT_REGION_CODES` — `{ all, americas, china, emea, pacific }` → VLR numeric codes.
- `EVENT_TIER_CODES` — `{ all, collegiate, game_changers, offseason, t3, vcl, vct }` → VLR numeric codes.
- `EventRegion`, `EventTier` — string literal types derived from the above.

## Routes

All routes return a raw `Response`. Callers must check `Response.ok` / `.status` themselves.

- `GET /events` — list events. Optional `page`, `region`, `tier`.
- `GET /event/:id/:slug` — single event by ID and slug.
- `GET /matches` — list upcoming matches. Optional `page`.
- `GET /matches/results` — list match results. Optional `page`.
- `GET /:id` — single match by ID.
- `GET /:id/:slug` — match by ID and slug.

## Intended Consumers

- `workers/valor` — used in `src/utils/matches.ts` and `src/workflows/match-tracker.ts` to fetch upcoming matches and results for the Discord match-tracker pipeline.

## Usage

```ts
import { client } from '@vlr-gg/vlr-client';
import type { EventTier } from '@vlr-gg/vlr-client/constants';

const response = await client('/matches', { page: '2' });
if (!response.ok) throw new Error(`vlr.gg ${response.status}`);
const html = await response.text();

// Path params are interpolated; remaining keys become query string entries.
const event = await client('/event/:id/:slug', { id: '2095', slug: 'champions-2026' });

// region / tier are mapped from friendly names to VLR numeric codes.
const events = await client('/events', {
	region: 'emea',
	tier: 'vct' satisfies EventTier,
});
```

## Build Output

Built with `tsdown` (see `tsdown.config.ts`). Two ESM entries with `.d.mts` types in `dist/`:

- `dist/index.{mjs,d.mts}` — the typed `client`.
- `dist/constants.{mjs,d.mts}` — `BASE_URL`, `DEFAULT_HEADERS`, region/tier code maps.

## Rate Limiting and Caching

None. The client makes a single `fetch` per call with no throttling, retry, or in-memory cache. Consumers (e.g. `workers/valor`) handle scheduling and any caching upstream.
