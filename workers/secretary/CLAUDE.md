# CLAUDE.md

**secretary** is a Cloudflare Worker with two scheduled Workflows. It watches Cloudflare Trust & Safety careers roles in London and searches for public activities near Stotfold, Bedfordshire. Both send Discord notifications through one bot application.

## Critical rules

- **Three surfaces, one Worker**: `CareersWatchWorkflow`, `LocalEventsWorkflow`, and the Hono `POST /interactions` handler. `src/index.ts` must export both Workflow classes and the `fetch` handler.
- **Careers use Greenhouse JSON**, not the client-rendered careers HTML.
- **Local events use the `AI` binding** with Alibaba Qwen native web search through AI Gateway. Do not make unmocked AI calls in tests.
- **Workflow step returns are JSON-serialized**. Pass plain arrays and objects, never a `Set`.
- **State is separated**: career seen/ignored ids in `CAREERS_STATE`, event ids in `EVENT_STATE`.
- **Discord interactions must be signature-verified** against the raw request body before parsing.
- **The `/interactions` route returns JSON only** for success and error responses.
- **Discord posts use the bot**, not an incoming webhook. Careers and local events use separate channel ids.
- **Event results require strict validation**: concrete date, source URL, location, and date within the 14-day window.
- **Use relative imports in tests**. Only `~` to `src` is aliased for Vitest.
- Run checks from the monorepo root and update `plans/` with behavior changes.

## Commands

| Command           | Description                            |
| ----------------- | -------------------------------------- |
| `pnpm cf-typegen` | Regenerate `worker-configuration.d.ts` |
| `pnpm deploy`     | Deploy to Cloudflare                   |
| `pnpm dev`        | Start local Wrangler development       |
| `pnpm test`       | Run Vitest once                        |
| `pnpm typecheck`  | Type-check source and tests            |

Trigger Workflows with `wrangler dev` running:

```sh
wrangler workflows trigger secretary-careers-watch
wrangler workflows trigger secretary-local-events
```

## Plans

- [Architecture](./plans/architecture.md)
- [Roadmap](./plans/roadmap.md)
- [Testing](./plans/testing.md)
- [Decisions](./plans/decisions.md)

For workshop-wide conventions, see [../../plans/style-guide.md](../../plans/style-guide.md) and [../../plans/toolchain.md](../../plans/toolchain.md).
