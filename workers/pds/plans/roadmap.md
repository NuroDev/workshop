# Roadmap

## Now

- Operate as a stable single-user PDS for `nuro.dev` on Cloudflare.
- Maintain the `@getcirrus/pds@0.13.0` patch until upstream merges the empty
  collection cache pruning fix.

## Next

- Re-evaluate the patch on each `@getcirrus/pds` upgrade — drop it if upstream
  ships an equivalent fix.

## Later

- Track upstream `@getcirrus/pds` releases for OAuth, account export, and
  multi-handle improvements.

## Open questions

- Is there value in adding a worker test suite given the worker is a one-line
  re-export? (Probably no — testing belongs upstream in `@getcirrus/pds`.)
- Should the operator runbooks in `guides/` be moved into `plans/` or kept as
  user-facing docs alongside `README.md`?
