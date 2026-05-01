# Roadmap

## Now

- Stable surface: `ScheduleController` + `createTask` consumed by `workers/valor` and `workers/foundation`.

## Next

- Nothing committed.

## Later

- Potential additions if other shared worker primitives emerge (the package name is generic enough to host more than just scheduling).
- Consider a richer cron matcher (range/normalisation) so `* * * * *` and equivalents do not need to match the registered string byte-for-byte.

## Open questions

- Should `scheduled` throw or rethrow handler errors so Cloudflare retries the cron, instead of letting `Promise.all` reject silently to the runtime?
- Is the `console.warn`-on-miss behaviour the right default, or should unmatched crons be a hard error in dev?
- Should the package expand beyond scheduling (HTTP helpers, env validation, etc.) or stay single-purpose and be renamed?
