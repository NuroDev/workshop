# Decisions

## 2026-07-25 — Zod schema as the single source of truth

**Context**: nanoflare needs one config shape shared by the CLI, dev server, and runtime, with room to grow into declarative resources.

**Decision**: Define `NanoflareConfigSchema` with Zod v4 and derive `NanoflareConfig` / `NanoflareConfigInput` from it. Validation happens once at the edge (`parseConfig`, returning a `better-result` `Result`); everything downstream consumes the parsed type.

**Consequences**: No hand-written config types to drift. Error presentation is uniform (`z.prettifyError`). Adding a field is a schema change plus consumers, nothing else.

## 2026-07-25 — No config-file loading in the PoC

**Context**: A `nanoflare.config.ts` is clearly coming, but the PoC only needs CLI flags.

**Decision**: Ship schema + `parseConfig` only; defer file loading and `defineConfig` to the roadmap.

**Consequences**: The CLI builds its input object from flags. File loading lands later without breaking the API.
