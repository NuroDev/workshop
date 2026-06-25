# Roadmap — `workers/ezpz-works`

## Now (done)

- Direction A landing page built on EmDash: hero, trust strip, services, quote.
- Quote form wired to a public `ezpz` plugin route → `quote_requests` storage.
- CMS-or-seed-fallback rendering so the page always shows.
- Monorepo integration: `@workers/ezpz-works`, root build/deploy/versions
  scripts, pnpm supply-chain + build exceptions.

## Next

- **Provision real Cloudflare bindings** (D1 `ezpz-works`, R2 `ezpz-works-media`,
  KV) and first deploy. After deploy: complete admin setup, `POST` the
  `ensure-home` route to bootstrap the Home page, then publish it in admin.
- **Auto-publish the bootstrapped page** — `ctx.content.create` only makes a
  draft; investigate an EmDash publish API (or content `update` with status) so
  `ensure-home` can publish directly and skip the manual publish step.
- **Admin view for submissions** — a small `ezpz` plugin admin page listing
  `quote_requests` (the storage + route already exist; add the UI).
- **Submission notification** — a `content:afterSave`-style hook or a notify
  plugin with `email:send` capability to email new quote requests.
- **Real photography** — replace the hatched placeholder panels in `Hero` and
  `Services` with real project photos (hero/service `imageUrl` fields, or wire
  the EmDash media library once a block media picker exists).

## Later

- No-JS form fallback (currently the quote form requires JavaScript).
- Spam protection on the public quote route (rate limiting / turnstile).
- Favicon / OG image set for the brand.

## Open questions

- Should submissions live in EmDash plugin storage (current) or a dedicated D1
  table queried via Drizzle? Storage keeps it self-contained; a table would be
  easier to export/report on.
- Keep `worker_loaders` (Dynamic Workers, paid) or drop it since the only plugin
  is trusted/template-local?
