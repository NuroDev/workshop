---
'@nurodev/workspace': minor
---

Add the `no-restricted-export-imports` lint rule, and turn it on in the Oxlint preset to keep zod out of a `./client` export. It reports at the import and shows the chain of files from the export to that import. It replaces the zod check in `defineRepositoryTests`, which no longer looks at what a client loads.
