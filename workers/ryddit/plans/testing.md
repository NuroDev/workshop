# Testing

Vitest on the `@cloudflare/vitest-pool-workers` runtime. Run from the repo root
(`pnpm test`) or this directory (`pnpm test` / `pnpm test:watch`).

## Layout

- `__tests__/*.test.ts` — one suite per concern.
- `__tests__/fixtures.ts` — raw Reddit responses (`listing(data)` wraps a `t3`
  in the `[postListing, commentListing]` envelope) for each post kind.
- `__tests__/mocks/server.ts` + `setup.ts` — MSW server (`onUnhandledRequest:
'bypass'`, reset between tests), wired via `vitest.config.ts` `setupFiles`.
- `__tests__/env.d.ts` — `/// <reference types="@cloudflare/vitest-pool-workers/types" />`
  so `cloudflare:test` types resolve.

## What's covered

| Suite               | Asserts                                                                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `crawler.test.ts`   | UA classification (Discordbot/Telegram/… → crawler; Chrome → not).                                                                            |
| `parse.test.ts`     | Each kind → normalized `Post`; `&amp;` decoding, gallery resolution, video fallback URL, NSFW thumbnail withheld, empty listing → `null`.     |
| `permalink.test.ts` | `parsePermalink` extracts `{ subreddit, id }` from full/bare/slug-less URLs; returns `null` for non-permalinks.                               |
| `render.test.ts`    | HTML carries the right `og:`/`twitter:` tags per kind; `/v/` proxy URL; HTML escaping; NSFW prefix.                                           |
| `oembed.test.ts`    | Discovery href params + oEmbed JSON shape.                                                                                                    |
| `router.test.ts`    | MSW mocks `www.reddit.com`: crawler → 200 OG HTML; browser → 302 (no fetch); trailing-slash → 301; `/v/:id` → 302; `/oembed` JSON; `/` → 307. |

## Patterns

- Mock Reddit with `server.use(http.get('https://www.reddit.com/…json', …))`;
  MSW matches the path and ignores the `?raw_json=1` query.
- Use `app.request(path, { headers }, env)` (not `testClient`) when a test needs
  to set the `User-Agent` to exercise the crawler-vs-browser branch.
- The crawler path hits the `cache()` middleware, which calls `waitUntil` — pass
  an `ExecutionContext` (`createExecutionContext()` + `waitOnExecutionContext()`
  from `cloudflare:test`) as the 4th `app.request` arg, or the request throws.
- The browser-redirect path makes **no** Reddit request — assert the 302
  `Location` without any mock.
- Hono JSX renders void tags as `<meta .../>` (no space before `/>`); assert
  against that exact form.
