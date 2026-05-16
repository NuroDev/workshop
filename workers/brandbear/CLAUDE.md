# brandbear

Cloudflare Worker that turns a domain into a structured brand profile — logo,
name, description, colours, fonts, social links — by scraping the site. v1
ships a static-fetch fast-path; Browser Rendering + Workflows + AI enrichment
are sequenced in [`./plans/roadmap.md`](./plans/roadmap.md).

Public origin (planned): `brandbear.org`.

## Critical rules

- **No live network in unit tests.** Fixtures live in
  `__tests__/fixtures/html/` and are loaded with Vite's `?raw` import. The
  Workers test pool blocks arbitrary `readFileSync`.
- **Domain canonicalisation always goes through `canonicaliseDomain`** in
  `src/lib/domain.ts` — never trust the route param shape directly.
- **Asset URLs in responses point at our R2-backed worker route**, not the
  source URLs from the scraped site. Stay in control of the asset CDN even
  when we redirect.
- **`BrandbearBot/1.0` UA must surface `BOT_CONTACT_EMAIL`** so site owners
  can reach us. Wired via `userAgent()` in `src/fetchers/http.ts`.
- **The `database_id` and KV `id` in `wrangler.jsonc` are placeholders** —
  run `wrangler d1 create brandbear-data` and `wrangler kv namespace create
brandbear-cache` and paste the returned ids in before any non-local deploy.
- **`REFRESH_SECRET` is a required secret.** `POST /v1/brands/:domain/refresh`
  returns `401 refresh_disabled` until it's set (locally in `.env`, remotely
  via `wrangler secret put REFRESH_SECRET`). Stop-gap until API keys land —
  see `plans/decisions.md` (2026-05-15 hardening pass).

## Quick commands

| Command                       | Description                            |
| ----------------------------- | -------------------------------------- |
| `bun run dev`                 | `wrangler dev` against local Miniflare |
| `bun run deploy`              | `wrangler deploy`                      |
| `bun run cf-typegen`          | Regenerate `worker-configuration.d.ts` |
| `bun run db:generate`         | `drizzle-kit generate` D1 migration    |
| `bun run db:migrate:local`    | Apply migrations to the local D1       |
| `bun run db:migrate:remote`   | Apply migrations to the remote D1      |
| `bun run test` / `test:watch` | Vitest (Cloudflare Workers pool)       |
| `bun run typecheck`           | `tsgo` against runtime + tests configs |

## Plans

- [Architecture](./plans/architecture.md) — request flow, bindings,
  extraction pipeline, schema, caching strategy
- [Roadmap](./plans/roadmap.md) — Now / Next / Later / Open questions
- [Testing](./plans/testing.md) — fixtures, golden set, what we don't test
- [Decisions](./plans/decisions.md) — ADR log

For workshop-wide style/toolchain rules, see
[../../plans/style-guide.md](../../plans/style-guide.md) and
[../../plans/toolchain.md](../../plans/toolchain.md).
