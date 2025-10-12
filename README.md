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
Check API health and availability.

**Response:**
```json
{
  "data": null,
  "error": null
}
```

---

### Events

#### `GET /events`
Get tournament events with filtering and cursor-based pagination.

**Query Parameters:**
- `cursor` (optional): ISO datetime cursor for pagination
- `limit` (optional): Number of results per page (1-100, default: 20)
- `order` (optional): Sort order - `asc` or `desc` (default: `desc`)
- `status` (optional): Filter by status - `upcoming`, `ongoing`, or `completed`
- `tier` (optional): Filter by tier - `vct`, `vcl`, `t3`, `game_changers`, `collegiate`, or `offseason` (default: `vct`)

**Response:**
```json
{
  "cursor": "2024-08-25T00:00:00.000Z",
  "data": [
    {
      "id": 2097,
      "url": "https://www.vlr.gg/event/2097/vct-champions-2024",
      "title": "VCT Champions 2024",
      "logo": "https://owcdn.net/img/...",
      "dateStart": "2024-08-01T00:00:00.000Z",
      "dateEnd": "2024-08-25T00:00:00.000Z",
      "prize": 1000000,
      "tier": "vct",
      "regionCode": "INT",
      "regionName": "International",
      "status": "completed"
    }
  ],
  "error": null
}
```

#### `GET /events/:id`
Get a single tournament event by ID.

**Path Parameters:**
- `id`: Event ID (positive integer)

**Response:**
```json
{
  "data": {
    "id": 2097,
    "url": "https://www.vlr.gg/event/2097/vct-champions-2024",
    "title": "VCT Champions 2024",
    "logo": "https://owcdn.net/img/...",
    "dateStart": "2024-08-01T00:00:00.000Z",
    "dateEnd": "2024-08-25T00:00:00.000Z",
    "prize": 1000000,
    "tier": "vct",
    "regionCode": "INT",
    "regionName": "International",
    "status": "completed"
  },
  "error": null
}
```

---

## Interactive Documentation

Visit the deployed API to access interactive Scalar documentation where you can explore and test all endpoints.

## Development

This project uses Bun as its package manager and runtime. See [CLAUDE.md](./CLAUDE.md) for detailed development instructions.

```bash
# Install dependencies
bun install

# Run in development mode (with scheduled triggers)
bun run dev

# Run in development mode (without scheduled triggers)
bun run start

# Run tests
bun test

# Deploy to Cloudflare Workers
bun run deploy
```

## License

This project is not affiliated with VLR.gg or Riot Games.
