# @workers/site-classic

Read [`README.md`](./README.md) before you change the presence widgets, the security headers, the effects, the icons, or the styles.

- After a change to how a page looks, run `pnpm test:visual`, which needs Docker. When the difference is intended, add `--update-snapshots` and look at each changed image.
- After a change to the Content-Security-Policy or an inline script, also run `pnpm test:visual`. The dev server sends no policy.
- `pnpm test` builds this Worker and `discord-presence` first. `vp test run` alone tests the last build.
