# API

## Exports

| Export                  | Kind     | Description                                                                                                |
| ----------------------- | -------- | ---------------------------------------------------------------------------------------------------------- |
| `NanoflareConfigSchema` | schema   | Zod object: `compatibilityDate?`, `compatibilityFlags`, `entry`, `host`, `name`, `port` (defaults applied) |
| `NanoflareConfig`       | type     | `z.output` of the schema (defaults applied)                                                                |
| `NanoflareConfigInput`  | type     | `z.input` of the schema (pre-defaults)                                                                     |
| `parseConfig(input)`    | function | `Result<NanoflareConfig, ConfigError>`; never throws                                                       |
| `ConfigError`           | class    | `TaggedError('ConfigError')` carrying `issues` and a pretty `message`                                      |

## Defaults

- `compatibilityFlags`: `[]`
- `host`: `localhost`
- `name`: `worker` (lowercase alphanumeric + `-`/`_`, must not start with a separator)
- `port`: `8787` (`0` = ephemeral)
- `compatibilityDate`: none here; the dev server falls back to the installed workerd binary's date (see `defaultCompatibilityDate` in `@nanoflare/runtime`)

## Consumers

- `@nanoflare/cli` — `dev` command parses flags through `parseConfig`; `startDevServer` takes a `NanoflareConfig`
- `nanoflare` — re-exports everything

## Build output

`dist/index.mjs` + `dist/index.d.mts`, ESM only, built with tsdown.
