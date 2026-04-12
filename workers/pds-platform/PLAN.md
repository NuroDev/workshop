# PDS Platform — Status & Remaining Work

## Implemented

### Core Platform

- Scaffold from app-worker (TanStack Start + Vite 8 + Cloudflare Workers)
- Auth: Better Auth with email/password, passkeys, 2FA
- Database: D1 via Drizzle ORM — `pds_instance`, `pds_domain`, `blob_usage`, `user.isAdmin`
- Crypto: secp256k1 key generation, bcrypt hashing, JWT/auth token generation (matching Cirrus format)
- Cloudflare API client: dispatch worker CRUD, per-tenant R2 bucket CRUD, custom hostname management
- PDS worker template: pre-bundled `@getcirrus/pds` (1MB ES module via esbuild)

### Provisioning

- Full pipeline: validate -> generate secrets -> create D1 records -> create R2 bucket -> deploy dispatch worker -> health check -> activate
- Environment-aware: skips Cloudflare API calls in local dev, uses Dynamic Worker Loaders instead
- Dual-mode dispatch routing: dashboard traffic to TanStack Start, PDS traffic to user workers

### Account Migration

- Identity resolution: handle -> DID -> PDS endpoint via `@atcute/identity-resolver`
- Source PDS authentication via `createSession`
- Repository export (CAR file via `getRepo`) and import (`importRepo`)
- Blob transfer: `listMissingBlobs` -> `getBlob` -> `uploadBlob` loop (resumable)
- Preference migration: `getPreferences` -> `putPreferences`
- PLC identity update: `requestPlcOperationSignature` -> `signPlcOperation` -> submit to `plc.directory`
- Migration wizard UI: 5-step flow (resolve handle, configure, migrating, identity update, complete)

### Billing & Quotas

- Tier limits: free (1 GB), pro (10 GB) in `src/lib/billing.ts`
- Hourly metering cron: queries R2 bucket usage API per tenant, upserts daily snapshots
- Quota enforcement: suspends PDS instances exceeding tier limit after metering
- Reactivation: auto-reactivates suspended instances after tier upgrade if under new limit
- Dispatch routing blocks traffic to suspended PDS with 503 + descriptive error
- Storage page: usage bar, warning banner at >80%, suspension alert, tier-aware limits

### Custom Domains

- Add/remove custom domains with DNS TXT verification tokens
- Hourly cron polls `_atproto.<domain>` TXT records via Cloudflare DNS-over-HTTPS
- Domains page: subdomain display, custom domain list with verification badges, add form, DNS instructions

### Admin Dashboard

- `isAdmin` flag on user table (migration included)
- `requireAdmin` guard on all admin actions
- Overview page: user count, instance count, status breakdown (active/provisioning/suspended/error)
- Instances page: searchable table with status badges, inline suspend/activate/delete actions
- Server actions: `getAdminOverview`, `listInstances`, `getInstanceDetail`, `suspendInstance`, `activateInstance`, `deleteInstance`

### Scheduled Jobs

- DNS verification: polls pending custom domains hourly
- Blob metering + quota enforcement: meters R2 usage then suspends over-limit instances
- Cleanup: deletes PDS instances stuck in error state for >1 hour

### UI

- Landing page with PDS platform branding and feature cards
- Provisioning wizard (5-step: hostname, handle, password, region, review)
- Migration wizard (5-step: resolve, configure, migrating, identity, complete)
- PDS dashboard with status badge, identity info, quick actions
- Settings page with PDS info and danger zone (delete)
- Domains page with add/remove/verification flow
- Storage page with usage bar, alerts, billing info
- Admin overview and instance management

### Tests

- 61 tests across 12 files, all passing
- Coverage: crypto, provisioning, dispatch resolution, domains, blob usage, billing, migration
- Uses `seedTestPds` helper to bypass `@atproto/crypto` Miniflare limitation
- Vitest with `@cloudflare/vitest-pool-workers` (runs in Workers runtime)

---

## Remaining: Production Deployment

The only remaining work is configuration and infrastructure — no new code needed.

### 1. Choose a domain

Replace all `pds.example.com` / `pds-platform.example.com` placeholders:

| File                                         | Constant               |
| -------------------------------------------- | ---------------------- |
| `src/worker.ts`                              | `PLATFORM_HOSTNAME`    |
| `src/lib/provisioning.ts`                    | `PLATFORM_HOSTNAME`    |
| `src/components/pds/provisioning-wizard.tsx` | subdomain suffix in UI |
| `src/routes/_protected/pds/migrate.tsx`      | subdomain suffix in UI |
| `wrangler.jsonc`                             | `routes` pattern       |

### 2. Create Cloudflare resources

```bash
# D1 database
npx wrangler d1 create pds-platform-data
# Update database_id in wrangler.jsonc

# Dispatch namespace
npx wrangler dispatch-namespace create pds-workers

# R2 bucket for platform assets (avatars, etc.)
npx wrangler r2 bucket create pds-platform-assets

# API token (Dashboard -> My Profile -> API Tokens)
# Permissions needed: Workers Scripts (Edit), R2 Storage (Edit), Account Settings (Read)
```

### 3. Set secrets

```bash
npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put BETTER_AUTH_URL
npx wrangler secret put CLOUDFLARE_ACCOUNT_ID
npx wrangler secret put CLOUDFLARE_API_TOKEN
npx wrangler secret put PLATFORM_ENCRYPTION_KEY
```

### 4. DNS configuration

- Add the platform domain to Cloudflare
- Configure wildcard route for `*.pds.yourdomain.com`
- Set up Cloudflare for SaaS for custom hostname support (allows user custom domains)

### 5. Deploy

```bash
bun run build:pds-template   # Build the PDS worker bundle
bun run db:migrate:remote    # Apply D1 migrations
bun run deploy               # Build + deploy to Cloudflare
```

### 6. Smoke test

- Register an account on the platform
- Walk through the provisioning wizard
- Verify the PDS responds at the subdomain (`https://<name>.pds.yourdomain.com/xrpc/_health`)
- Test login with the Bluesky app using the PDS hostname as the service URL
- Test account migration from bsky.social

---

## Future Enhancements (not planned)

- **Payment integration** — Stripe for pro tier upgrades (billing enforcement is in place, just no payment flow)
- **Email notifications** — Usage alerts, migration confirmations (requires email infrastructure)
- **Admin instance detail page** — `/admin/$instanceId` with full config, domains, usage history
- **Platform metrics** — Cloudflare Analytics Engine for time-series data (provisioning rates, storage trends)
- **Rate limiting** — On provisioning and Cloudflare API calls to prevent abuse
