# Architecture

## What it does

Single-user AT Protocol Personal Data Server (PDS) running on Cloudflare Workers.
The worker is a thin re-export of `@getcirrus/pds` — all PDS logic (XRPC endpoints,
repo storage, blob handling, identity, sequencer, sessions) lives in that package.

Custom domain: `nuro.pds.nuro.dev`. Account: `did:plc:qrn3aabiuek2nu2nb4nxtorp` /
handle `nuro.dev`.

## Entry point

`src/index.ts` is one line:

```ts
export { default, AccountDurableObject } from '@getcirrus/pds';
```

The default export is the fetch handler; `AccountDurableObject` is the per-account
Durable Object class that owns repo state.

## Components (provided by @getcirrus/pds)

- **Fetch handler** — Hono-based router serving XRPC, `.well-known/did.json`,
  health, and OAuth/session endpoints.
- **`AccountDurableObject`** — Durable Object holding the user's repo. Uses
  SQLite-backed DO storage for blocks, records, collections cache, and sequencer
  state. Single instance per account.
- **R2 (`BLOBS` binding)** — stores uploaded blobs (images, video).
- **Signing** — secp256k1 keypair signs commits and DID document; JWT secret
  signs session tokens.

## Request / data flow

1. Request hits the Worker at `nuro.pds.nuro.dev` (or `localhost:5173` in dev).
2. `@getcirrus/pds` fetch handler routes the request (XRPC, well-known, etc.).
3. Reads/writes route into the `ACCOUNT` Durable Object via RPC for repo
   operations; blob reads/writes go to the `BLOBS` R2 bucket.
4. Commits are signed with `SIGNING_KEY`; sessions are signed with `JWT_SECRET`.

## Bindings (wrangler.jsonc)

| Binding   | Type           | Notes                                |
| --------- | -------------- | ------------------------------------ |
| `ACCOUNT` | Durable Object | class `AccountDurableObject`, SQLite |
| `BLOBS`   | R2 bucket      | bucket name `pds-blobs`              |

Migrations: `v1` creates `AccountDurableObject` as a `new_sqlite_classes` DO.

## Vars (public, in wrangler.jsonc)

| Var                  | Value / purpose                                        |
| -------------------- | ------------------------------------------------------ |
| `DID`                | `did:plc:qrn3aabiuek2nu2nb4nxtorp`                     |
| `HANDLE`             | `nuro.dev`                                             |
| `PDS_HOSTNAME`       | `nuro.pds.nuro.dev`                                    |
| `SIGNING_KEY_PUBLIC` | secp256k1 public key (for DID document)                |
| `DATA_LOCATION`      | `eu` — DO placement; **CANNOT** be changed post-deploy |
| `INITIAL_ACTIVE`     | `false` — repo deactivated until `pnpm pds activate`   |
| `EMAIL`              | account contact email                                  |

## Secrets (.dev.vars locally, Wrangler secrets in prod)

| Secret          | Purpose                                |
| --------------- | -------------------------------------- |
| `AUTH_TOKEN`    | Bearer token for PDS write operations  |
| `JWT_SECRET`    | Signs session JWTs                     |
| `PASSWORD_HASH` | Bcrypt of account password (app login) |
| `SIGNING_KEY`   | Private secp256k1 (signs commits)      |

## Build / dev

- Vite + `@cloudflare/vite-plugin` (no Wrangler dev server directly).
- `vite.config.ts` aliases `pino` → `pino/browser.js` because `@atproto`'s
  default pino transport doesn't run in the Workers runtime.

## Compatibility

- `compatibility_date`: `2026-01-01`
- `compatibility_flags`: `nodejs_compat`

## Observability

`observability.enabled = true` with logs and traces enabled.

## Operator CLI

`pnpm pds <cmd>` (provided by `@getcirrus/pds`): `init`, `migrate`, `identity`,
`activate`, `deactivate`, `status`, `passkey add`, `secret key|jwt|password`.
See `README.md` and `guides/` for migration / rename runbooks.
