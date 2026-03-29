# Valor

An unofficial VLR.gg REST API running on Cloudflare Workers. Scrapes professional Valorant esports data from VLR.gg and serves it through a typed OpenAPI interface.

**Live API**: [valor.nuro.gg](https://valor.nuro.gg)

> [!WARNING]
> This API relies on web scraping VLR.gg HTML and is prone to breaking when the website's structure changes. Use at your own risk in production environments.

## Features

- **Real-time Match Tracking** — Cloudflare Workflows poll live matches every ~15 seconds and transition through `upcoming → live → completed` states
- **Discord Notifications** — Webhook alerts on match start and completion
- **OpenAPI Documentation** — Fully typed API with Scalar docs UI and JSON spec
- **Cursor Pagination** — Efficient ID-based pagination for large datasets
- **Smart Caching** — TTL varies by match status (5 min upcoming, no-cache live, 1 hr completed)
- **Rate Limiting** — 1000 requests/minute per IP via Cloudflare bindings
- **Idempotent Upserts** — Safe concurrent writes with conflict resolution

## Tech Stack

| Category        | Technology                 |
| --------------- | -------------------------- |
| Runtime         | Cloudflare Workers         |
| Framework       | Hono + `@hono/zod-openapi` |
| Database        | Cloudflare D1 (SQLite)     |
| ORM             | Drizzle                    |
| Validation      | Zod                        |
| Documentation   | Scalar                     |
| Async Jobs      | Cloudflare Workflows       |
| Build           | Turborepo + tsdown         |
| Package Manager | Bun                        |

## API Endpoints

| Method | Path             | Description                                                    |
| ------ | ---------------- | -------------------------------------------------------------- |
| `GET`  | `/`              | API documentation (Scalar UI)                                  |
| `GET`  | `/health`        | Health check                                                   |
| `GET`  | `/matches`       | List matches (supports `status`, `eventId`, `limit`, `cursor`) |
| `GET`  | `/matches/{id}`  | Get match details with maps and player stats                   |
| `POST` | `/matches/track` | Trigger match discovery and workflow dispatch (auth required)  |
| `GET`  | `/spec.json`     | OpenAPI 3.1.0 specification                                    |

### Response Format

All endpoints return a consistent envelope:

```json
{
	"data": { ... },
	"error": null
}
```

Paginated responses include a cursor:

```json
{
	"cursor": "next_cursor_value",
	"data": [...],
	"error": null
}
```

## Project Structure

```
valor/
├── src/
│   ├── db/              # Drizzle ORM instance, Zod schemas, and D1 migrations
│   ├── middleware/       # Bearer auth, smart caching, rate limiting
│   ├── routes/          # OpenAPI-typed Hono route handlers
│   ├── utils/           # Discord embeds, match scheduling, upserts
│   ├── index.ts         # Worker entry point + MatchTrackerWorkflow
│   ├── router.ts        # OpenAPI Hono router setup
│   └── scheduled.ts     # Hourly cron handler
├── __tests__/           # Vitest + Miniflare test suite
├── drizzle.config.ts    # Drizzle ORM config
├── vitest.config.ts     # Vitest config
└── wrangler.jsonc       # Cloudflare Worker config
```

### Monorepo Packages

This worker depends on four internal packages:

| Package             | Description                                    |
| ------------------- | ---------------------------------------------- |
| `@valor/database`   | Shared Drizzle schema definitions and enums    |
| `@valor/parser`     | VLR.gg HTML parser using htmlparser2           |
| `@valor/vlr-client` | Typed HTTP client for VLR.gg                   |
| `@valor/workflows`  | Workflow base class (`MatchTrackerEntrypoint`) |

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) v1.3.10+
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/) (authenticated)
- Cloudflare account with Workers

### Installation

```bash
# Clone the repository
git clone https://github.com/nurodev/workshop.git
cd workshop

# Install dependencies
bun install
```

### Local Development

```bash
# Create local D1 database and apply migrations
bun run db:migrate:local

# Start the development server
bun run dev
```

The API will be available at `http://localhost:8787`.

## Commands

### Development

```bash
bun run dev              # Start local dev server
bun run cf-typegen       # Generate Cloudflare Worker types
```

### Testing

```bash
bun run test             # Run all tests
bun run test:watch       # Run tests in watch mode
bun vitest <pattern>     # Run a single test file
```

### Database

```bash
bun run db:generate      # Generate Drizzle migrations
bun run db:migrate:local # Apply migrations locally
bun run db:migrate:prod  # Apply migrations to production
```

### Deployment

```bash
bun run deploy           # Deploy to Cloudflare Workers
```

> [!NOTE]
> Linting and formatting commands (`bun run check`, `bun run format`, `bun run lint`) should be run from the monorepo root.

## Architecture

### Request Flow

```
Request → Rate Limiter → Cache Middleware → Auth (if needed) → Zod Validation → Handler → Response
```

### Cloudflare Bindings

| Binding               | Type        | Description                   |
| --------------------- | ----------- | ----------------------------- |
| `API_TOKEN`           | Variable    | Bearer token for auth         |
| `DB`                  | D1 Database | SQLite database               |
| `DISCORD_WEBHOOK_URL` | Secret      | Discord webhook notifications |
| `MATCH_TRACKER`       | Workflow    | Match tracking workflow       |
| `RATE_LIMITER`        | Rate Limit  | 1000 req/min per IP           |

### Data Flow

```
VLR.gg HTML → VlrClient → Parser → MatchTrackerWorkflow → D1 → API Routes → JSON
```

### Scraping Pipeline

1. **Cron trigger** runs hourly (`0 * * * *`)
2. Fetches match list from VLR.gg
3. Filters to live/upcoming matches
4. Dispatches `MatchTrackerWorkflow` per match

### Match Tracking

The `MatchTrackerWorkflow` handles per-match tracking with lifecycle hooks:

- Polls every ~15 seconds for live matches
- Sleeps until scheduled time for upcoming matches
- Transitions through `upcoming → live → completed` states
- Sends Discord notifications on match start and completion
- Uses exponential backoff retries

### Database Schema

| Table                    | Description                           |
| ------------------------ | ------------------------------------- |
| `events`                 | Esports events and tournaments        |
| `match_maps`             | Individual maps within matches        |
| `matches`                | Match data with team/event references |
| `player_match_map_stats` | Per-player per-map statistics         |
| `players`                | Player information                    |
| `teams`                  | Team information                      |

All timestamps are stored as Unix milliseconds. All inserts use `onConflictDoUpdate` for idempotent upserts.

### Caching Strategy

| Match Status | TTL    |
| ------------ | ------ |
| Upcoming     | 5 min  |
| Live         | None   |
| Completed    | 1 hour |
| 404          | 1 min  |

## License

MIT
