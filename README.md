# Valor

An unofficial REST API for [VLR.gg](https://www.vlr.gg) - providing structured access to Valorant esports data including matches, events, news, rankings, and player statistics.

## Features

- 🎯 RESTful API with OpenAPI documentation
- 📊 Live match scores, results, and upcoming matches
- 🏆 Tournament events (completed and upcoming)
- 📰 Latest esports news
- 🌍 Regional team rankings
- 📈 Player statistics with customizable timeframes
- ⚡ Built on Cloudflare Workers for global edge performance
- 🔒 Type-safe with Zod schema validation

> [!WARNING]
> This API relies on web scraping VLR.gg HTML and is prone to breaking when the website's structure changes. Use at your own risk in production environments.

## API Endpoints

### Health

#### `GET /health`
Check API and VLR.gg availability.

**Response:**
```json
{
  "data": null,
  "error": null
}
```

---

### Matches

#### `GET /matches/live_score`
Get currently live matches with scores.

**Response:**
```json
{
  "data": [
    {
      "url": "https://www.vlr.gg/...",
      "event": "VCT Americas",
      "series": "Best of 3",
      "status": "LIVE",
      "time": "12:00 PM",
      "eta": "30min",
      "thumbnailUrl": "https://...",
      "teams": [
        {
          "name": "Team A",
          "flag": "us",
          "score": "1"
        },
        {
          "name": "Team B",
          "flag": "br",
          "score": "0"
        }
      ]
    }
  ],
  "error": null
}
```

#### `GET /matches/upcoming`
Get scheduled upcoming matches.

#### `GET /matches/results`
Get completed match results.

---

### Events

#### `GET /events/completed?page=1`
Get completed tournaments and events.

**Query Parameters:**
- `page` (optional): Page number (1-100, default: 1)

**Response:**
```json
{
  "data": [
    {
      "url": "https://www.vlr.gg/event/...",
      "title": "VCT Champions 2024",
      "thumbnailUrl": "https://...",
      "dates": "Aug 1 - Aug 25",
      "prize": "$1,000,000",
      "region": "international",
      "status": "Completed"
    }
  ],
  "error": null
}
```

#### `GET /events/upcoming`
Get upcoming tournaments and events.

---

### News

#### `GET /news`
Get latest Valorant esports news articles.

**Response:**
```json
{
  "data": [
    {
      "url": "https://www.vlr.gg/...",
      "title": "Article Title",
      "description": "Article preview text...",
      "author": "Author Name",
      "date": "2h ago"
    }
  ],
  "error": null
}
```

---

### Rankings

#### `GET /rankings/:region`
Get team rankings for a specific region.

**Path Parameters:**
- `region`: Region code (see available regions below)

**Available Regions:**
- `na` - North America
- `eu` - Europe
- `ap` - Asia-Pacific
- `br` - Brazil
- `kr` - Korea
- `jp` - Japan
- `la` - Latin America
- `la-n` - Latin America North
- `la-s` - Latin America South
- `oce` - Oceania
- `mn` - MENA
- `cn` - China
- `gc` - Game Changers
- `col` - Collegiate

**Response:**
```json
{
  "data": [
    {
      "rank": 1,
      "team": "Team Name",
      "country": "us",
      "rating": 1000,
      "url": "https://www.vlr.gg/team/...",
      "logoUrl": "https://..."
    }
  ],
  "error": null
}
```

---

### Statistics

#### `GET /stats/:region?timespan=30d`
Get player statistics for a specific region and timeframe.

**Path Parameters:**
- `region`: Region code (`na`, `eu`, `ap`, `jp`, `mn`, `oce`, `la`)

**Query Parameters:**
- `timespan`: Time period - `30d`, `60d`, `90d`, or `all` (default: `30d`)

**Response:**
```json
{
  "data": [
    {
      "player": "Player Name",
      "org": "Team Name",
      "url": "https://www.vlr.gg/player/...",
      "agents": ["Jett", "Raze"],
      "rating": 1.25,
      "averageCombatScore": 250,
      "killDeathRatio": 1.5,
      "kills": 1500,
      "deaths": 1000,
      "assists": 500,
      "killsPerRound": 0.85,
      "assistsPerRound": 0.25,
      "firstKills": 200,
      "firstKillsPerRound": 0.15,
      "firstDeaths": 150,
      "firstDeathsPerRound": 0.10,
      "averageDamagePerRound": 160,
      "headshotPercentage": 25,
      "clutchSuccessPercentage": 35,
      "maxKills": 35,
      "rounds": 2000
    }
  ],
  "error": null
}
```

---

## Interactive Documentation

Visit the deployed API to access interactive Scalar documentation where you can explore and test all endpoints.

## Development

This is a Bun monorepo. See [CLAUDE.md](./CLAUDE.md) for detailed development instructions.

```bash
# Install dependencies
bun install

# Run in development mode
bun run dev

# Run tests
bun test

# Build all packages
bun run build
```

## License

This project is not affiliated with VLR.gg or Riot Games.
