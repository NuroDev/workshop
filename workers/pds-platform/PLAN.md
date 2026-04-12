# PDS Platform — Remaining Work

## What's Done

- Scaffold + auth (Better Auth: email/password, passkeys, 2FA)
- Database schema (pds_instance, pds_domain, blob_usage) + migrations
- Crypto utilities (secp256k1 keys, bcrypt, JWT secrets, auth tokens)
- Cloudflare API client (dispatch workers, R2 buckets, custom hostnames)
- PDS worker template bundler (1MB pre-built @getcirrus/pds bundle)
- Provisioning pipeline (local dev + production paths)
- Dispatch routing (dual-mode: dashboard + PDS dispatch via hostname)
- Dynamic Worker Loaders for local dev
- Provisioning wizard (5-step: hostname, handle, password, region, review)
- PDS dashboard, settings, storage, domains pages
- Custom domain management with DNS TXT verification
- Scheduled jobs (DNS polling, blob metering, stale cleanup)
- E2E tests (50 tests across 10 files, all passing)
- Full lint + typecheck + test suite passing

---

## Phase 2: Account Migration

Import existing Bluesky accounts from another PDS. This is the most complex remaining feature.

### Overview

A user with an existing `@handle.bsky.social` account should be able to migrate their identity and data to their new PDS without losing followers, posts, or their DID.

### Implementation Steps

1. **Migration wizard UI** (`src/routes/_protected/pds/migrate.tsx`)
    - User enters their existing Bluesky handle (e.g., `alice.bsky.social`)
    - Platform resolves the handle to a DID and current PDS endpoint using AT Protocol identity resolution (`@atcute/identity-resolver`)
    - Show the user what will happen: their data moves, followers stay, DID stays the same

2. **Resolve source PDS** (`src/lib/migration.ts`)
    - Resolve handle -> DID via `com.atproto.identity.resolveHandle`
    - Resolve DID -> DID document -> PDS endpoint (the `#atproto_pds` service entry)
    - Verify the source PDS is reachable

3. **Provision new PDS with `did:plc`**
    - Unlike new accounts (which use `did:web`), migrated accounts keep their existing `did:plc`
    - Provision the PDS with `INITIAL_ACTIVE: "false"` so it starts deactivated (no writes until migration completes)
    - The `DID` env var is set to the user's existing `did:plc:...` instead of a generated `did:web:...`

4. **Export repo from source PDS**
    - Authenticate to the source PDS (user provides their current password or an app password)
    - Call `com.atproto.sync.getRepo` to export the full repository as a CAR file
    - Stream the CAR file to the new PDS via `com.atproto.repo.importRepo`

5. **Export and import blobs**
    - Call `com.atproto.sync.listBlobs` on the source PDS
    - For each blob, fetch via `com.atproto.sync.getBlob` and upload to the new PDS via `com.atproto.repo.uploadBlob`
    - Track progress (blob count can be large for media-heavy accounts)

6. **Update DID document**
    - For `did:plc`: call `com.atproto.identity.signPlcOperation` on the source PDS to get a signed PLC operation pointing the DID to the new PDS endpoint
    - Submit the operation to the PLC directory
    - For `did:web`: update the `/.well-known/did.json` on the new PDS

7. **Activate the new PDS**
    - Call `com.atproto.server.activateAccount` on the new PDS
    - Update `pds_instance.status` to `active` in D1
    - Deactivate the old account on the source PDS (optional, happens automatically when the DID moves)

8. **Handle verification**
    - If the user wants to keep their handle (e.g., `alice.bsky.social`), the handle continues to resolve via the source PDS's hosted domains — they may need to switch to a custom handle or the platform subdomain
    - If using a custom domain handle, the `_atproto` TXT record needs to point to the new DID

### Dependencies

- `@atcute/client` — AT Protocol HTTP client for XRPC calls
- `@atcute/identity-resolver` — DID and handle resolution
- Existing Cirrus CLI migration code (`packages/pds/src/cli/commands/migrate.ts`) as reference

### Test Plan

- Unit test: DID resolution and PDS endpoint extraction
- Unit test: Migration state machine transitions
- Integration test: Mock source PDS with MSW, test full export/import flow
- Manual E2E: Migrate a test account from bsky.social to local PDS

---

## Phase 3: Billing Enforcement

The storage page shows usage and the metering cron collects data, but nothing blocks uploads past the free tier.

### Implementation Steps

1. **Define tier limits**
    - Free: 1 GB blob storage
    - Pro: 10 GB (or unlimited, TBD)
    - Store limits in a config constant, not in the database

2. **Quota check middleware** (`src/lib/quota.ts`)
    - Before the PDS worker handles a blob upload (`com.atproto.repo.uploadBlob`), check the user's current usage against their tier limit
    - Two approaches:
        - **Option A (dispatch layer):** Intercept blob upload requests in `worker.ts` before dispatching, check D1 usage, reject with 413 if over quota. Adds latency to every upload.
        - **Option B (periodic enforcement):** When the metering cron detects a user is over quota, update `pds_instance.status` to `suspended` and stop dispatching requests. Simpler but allows temporary overages between cron runs.
    - Recommended: **Option B** for simplicity, with a warning email/notification at 80% usage

3. **Usage alerts**
    - At 80% usage: show a warning banner on the dashboard
    - At 100% usage: show an error banner, prompt to upgrade
    - Consider email notifications (requires email infrastructure, could use Cloudflare Email Workers or a transactional email service)

4. **Upgrade flow**
    - Payment integration (Stripe or similar)
    - On successful payment, update `pds_instance.tier` to `pro`
    - On subscription cancellation, keep data but enforce free tier limits again

### Test Plan

- Unit test: Quota calculation from blob_usage data
- Unit test: Status transitions (active -> suspended when over quota)
- Integration test: Verify suspended PDS returns appropriate error

---

## Phase 4: Admin Dashboard

Platform-level view for managing all PDS instances.

### Implementation Steps

1. **Admin role** — Add an `isAdmin` boolean to the user table (or use a separate admin_users table). Protect admin routes with a role check.

2. **Admin routes** (`src/routes/_protected/admin/`)
    - `index.tsx` — Overview: total users, total PDS instances, aggregate storage usage, instances by status
    - `instances.tsx` — Paginated list of all PDS instances with search/filter by status, hostname, user email
    - `$instanceId.tsx` — Detail view of a specific PDS: full config, domains, blob usage history, ability to suspend/activate/delete

3. **Admin actions** (`src/actions/admin.action.ts`)
    - `listInstances(filters)` — Query pds_instance with pagination and filters
    - `getInstanceDetail(id)` — Full instance info including domains and usage
    - `suspendInstance(id)` / `activateInstance(id)` — Admin overrides
    - `deleteInstance(id)` — Nuclear option with confirmation

4. **Platform metrics**
    - Total blob storage across all tenants
    - PDS instances by status (active, provisioning, error, suspended)
    - Provisioning success/failure rate (from status transitions over time)
    - Could use Cloudflare Analytics Engine for time-series data

### Test Plan

- Unit test: Admin role authorization
- Unit test: Instance listing with pagination and filters
- Integration test: Admin suspend/activate flow

---

## Phase 5: Production Deployment

Configuration and infrastructure for going live.

### Steps

1. **Choose a domain** — Replace all `pds.example.com` / `pds-platform.example.com` placeholders:
    - `src/worker.ts` — `PLATFORM_HOSTNAME`
    - `src/lib/provisioning.ts` — `PLATFORM_HOSTNAME`
    - `src/components/pds/provisioning-wizard.tsx` — subdomain suffix display
    - `wrangler.jsonc` — `routes` pattern

2. **Create Cloudflare resources**
    - D1 database: `npx wrangler d1 create pds-platform-data` → update `database_id` in `wrangler.jsonc`
    - Dispatch namespace: `npx wrangler dispatch-namespace create pds-workers`
    - R2 bucket for platform assets: `npx wrangler r2 bucket create pds-platform-assets`
    - API token with permissions: Workers Scripts (Edit), R2 Storage (Edit), Account Settings (Read)

3. **Set secrets**

    ```bash
    npx wrangler secret put BETTER_AUTH_SECRET
    npx wrangler secret put BETTER_AUTH_URL
    npx wrangler secret put CLOUDFLARE_ACCOUNT_ID
    npx wrangler secret put CLOUDFLARE_API_TOKEN
    npx wrangler secret put PLATFORM_ENCRYPTION_KEY
    ```

4. **DNS configuration**
    - Add the platform domain to Cloudflare
    - Configure wildcard route for `*.pds.yourdomain.com`
    - Set up Cloudflare for SaaS for custom hostname support

5. **Deploy**

    ```bash
    bun run build:pds-template   # Build the PDS worker bundle
    bun run db:migrate:remote    # Apply D1 migrations
    bun run deploy               # Build + deploy to Cloudflare
    ```

6. **Smoke test**
    - Register an account
    - Walk through the provisioning wizard
    - Verify the PDS responds at the subdomain
    - Test login with the Bluesky app using the PDS hostname as the service URL
