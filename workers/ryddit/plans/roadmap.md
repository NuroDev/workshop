# Roadmap

## Now

- v1 shipped: core post embeds (text / image / gallery / native video),
  crawler-vs-browser redirect, oEmbed, share-link (`/s/`) resolution, `/v/`
  video proxy, NSFW handling — all over **unauthenticated** `.json`.

## Next

- **Validate the unauthenticated path in production.** Deploy and watch LogTape
  for `403`/`429` from `www.reddit.com`. This is the experiment that decides
  whether Phase 2 is needed.
- **Phase 2 — app-only OAuth** (only if v1 is blocked): add `src/reddit/auth.ts`
  (`client_credentials` token, cached in a `TOKENS` KV namespace) and an OAuth
  `RedditClient` impl against `oauth.reddit.com`. Add `REDDIT_CLIENT_ID` /
  `REDDIT_CLIENT_SECRET` secrets + `REDDIT_USER_AGENT` var. No caller changes.

## Later

- Comments: single-comment permalink embeds (`?context` / focused comment).
- External re-embeds: YouTube / Twitch / Twitter (via fxtwitter), crossposts, polls.
- Reddit video audio muxing (DASH video + audio → single MP4) for un-muted
  inline playback.
- Custom domain + route config.

## Open questions

- Does unauthenticated `.json` still work at all, post-policy-change? (drives Next)
- If OAuth is needed, is the 100 QPM free tier enough, or is response caching alone sufficient?
