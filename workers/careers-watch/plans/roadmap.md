# Roadmap

## Now

- Initial release: daily Trust & Safety + London watch, interactive Discord notifications with Open / Ignore.

## Next

- Surface ignored roles somewhere (a `/listings` command or a log) so an accidental Ignore can be undone without editing KV by hand.

## Later

- Make the filter configurable (department, city, board token) instead of hardcoded constants in `src/lib/filter.ts`, so the worker can watch other roles or companies.
- Detect and announce when a previously-seen matching role is **removed** (closed), not just added.

## Open questions

- Greenhouse's board API is public but undocumented. If its shape changes, the zod schema turns the break into a loud validation error (step retry + logs) rather than silent data loss. No SLA — worth a periodic check that the feed still resolves.
- First run posts every currently-open match (e.g. `Litigation Counsel`). Acceptable while the match count is tiny; revisit if the filter is ever widened.
