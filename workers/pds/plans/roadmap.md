# Roadmap

## Now

- Operate as a stable single-user PDS for `nuro.dev` on Cloudflare.

## Next

- Track upstream `@getcirrus/pds` releases and bump as new versions ship.

## Later

- Track upstream `@getcirrus/pds` releases for OAuth, account export, and
  multi-handle improvements.

## Open questions

- Is there value in adding a worker test suite given the worker is a one-line
  re-export? (Probably no — testing belongs upstream in `@getcirrus/pds`.)
- Should the operator runbooks in `guides/` be moved into `plans/` or kept as
  user-facing docs alongside `README.md`?
