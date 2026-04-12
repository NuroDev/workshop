# PT Pro Hub — Remaining Implementation Plan

## What's Built

- **API worker** (`pt-pro-hub-api`): 13 route modules, ~51 endpoints, 53 tests passing
- **Frontend worker** (`pt-pro-hub-app`): TanStack Start + React, dashboard, client management, sidebar nav, dark mode
- **Database schemas** (`@pt-pro-hub/database`): 26 tables across control-plane + tenant
- **Validators** (`@pt-pro-hub/validators`): 10 entry points covering all domain models
- **Auth** (Phase A complete): Better Auth with email/password, passkeys, 2FA integrated into frontend

---

## ~~Phase A: Auth Integration~~ ✅ COMPLETE

Implemented in commit `530c366`:

- `src/lib/auth/server.ts` — `getAuth()` factory with D1 adapter, passkeys, 2FA, prefixed IDs
- `src/lib/auth/client.ts` — `signIn`, `signOut`, `signUp`, `useSession` exports
- `src/actions/auth.action.ts` — `getSession`, `ensureSession` server functions
- `src/routes/api/auth/$.ts` — catch-all auth route handler
- `src/routes/login.tsx` — wired to `signIn.email()` with error handling + loading state
- `src/routes/register.tsx` — wired to `signUp.email()` with name/email/password
- `__root.tsx` — `beforeLoad` calls `getSession()`, passes session to context
- `_protected.tsx` — redirects to `/login` when no session, shows user name + sign out in sidebar
- D1 binding added to `wrangler.jsonc` for tenant auth tables

### Remaining: Per-tenant auth isolation

- Currently uses a single D1 binding — needs per-tenant D1 resolution in the app worker
- The `getAuth()` factory needs the tenant's D1 binding (resolved from subdomain or `X-Tenant-Slug` header)
- This will be addressed alongside Phase G (production infrastructure)

---

## Phase B: Wire Frontend to Live API

### B1. Server functions for API calls

- Create `src/actions/clients.action.ts` — `listClients`, `getClient`, `createClient`, `updateClient`, `archiveClient`
- Create `src/actions/exercises.action.ts` — `listExercises`, `getExercise`, `createExercise`
- Create `src/actions/workouts.action.ts` — `listWorkouts`, `getWorkout`, `createWorkout`, `duplicateWorkout`
- Create `src/actions/sessions.action.ts` — `listSessions`, `getSession`, `createSession`, `updateSession`
- All server functions call `apiClient()` from `src/lib/api.ts` with the tenant's API base URL

### B2. Replace mock data in pages

- `_protected/clients/index.tsx` — use `listClients` server function in route loader
- `_protected/clients/$clientId.tsx` — use `getClient` in route loader
- `_protected/dashboard.tsx` — aggregate stats from multiple API calls
- Add loading states (but NOT skeleton loaders)
- Add error boundaries for failed API calls

### B3. Add remaining frontend pages

- `_protected/exercises/index.tsx` — exercise library with category/muscle group filters and search
- `_protected/exercises/$exerciseId.tsx` — exercise detail with video player
- `_protected/workouts/index.tsx` — workout list with template filter
- `_protected/workouts/builder.tsx` — drag-and-drop workout builder with sections
- `_protected/workouts/$workoutId.tsx` — workout detail with nested sections/exercises
- `_protected/sessions/index.tsx` — session calendar/list view with date range filter
- `_protected/sessions/calendar.tsx` — calendar view (week/month) for sessions
- `_protected/nutrition/index.tsx` — client macro targets + daily log view
- `_protected/nutrition/$mealPlanId.tsx` — meal plan detail with nested meals/items
- `_protected/progress/$clientId.tsx` — measurements chart, photo comparison, PRs
- `_protected/habits.tsx` — habit list with daily check-in UI and streak display
- `_protected/payments.tsx` — payment plans, invoices, session credit tracking
- `_protected/messages.tsx` — conversation list + message thread view
- `_protected/settings.tsx` — tenant branding (logo, colors), timezone, currency, cancellation policy

---

## Phase C: Google Calendar Sync

### C1. Google Cloud setup

- Create Google Cloud project with Calendar API enabled
- Create OAuth 2.0 credentials (web application type)
- Add redirect URI: `https://api.ptprohub.com/v1/calendar/callback`
- Store `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as worker secrets

### C2. OAuth flow

- `GET /v1/calendar/connect` — generates Google OAuth URL with calendar scope, redirects PT
- `GET /v1/calendar/callback` — exchanges auth code for tokens, stores refresh token in `tenant_settings`
- `DELETE /v1/calendar/disconnect` — removes stored tokens

### C3. Bidirectional sync

- **Outbound** (session → Google Calendar):
    - On session create/update/delete, call Google Calendar API to create/update/delete event
    - Store `google_calendar_event_id` on the session record
    - Handle conflicts gracefully (event deleted externally)
- **Inbound** (Google Calendar → sessions):
    - Set up Google Calendar push notifications (watch channel) via `POST /v1/calendar/webhook`
    - On notification, fetch updated events and reconcile with local sessions
    - Watch channels expire — use a scheduled worker to renew them

---

## Phase D: Stripe Integration

### D1. Platform billing (PTs paying us)

- Add Stripe Checkout for PT subscription signup (trial → starter → pro)
- `POST /admin/billing/checkout` — create Stripe Checkout session for PT plan
- `POST /admin/billing/webhook` — handle `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated/deleted`
- Update tenant `plan` and `stripeSubscriptionId` on webhook events
- Add billing management page in frontend settings

### D2. PT-to-client billing (Stripe Connect)

- Each PT connects their own Stripe account via Stripe Connect (Standard or Express)
- `GET /v1/payments/stripe/connect` — generates Stripe Connect onboarding link
- `GET /v1/payments/stripe/callback` — stores `stripe_account_id` in `tenant_settings`
- `POST /v1/payments/checkout` — creates Stripe Checkout session on the PT's connected account
- `POST /v1/payments/webhook` — handles payment events for the PT's connected account
- Wire invoice status updates to Stripe events (invoice paid → mark as paid in our system)

---

## Phase E: File Uploads (R2)

### E1. Exercise video upload

- `POST /v1/exercises/{id}/video` — accepts multipart form data
- Upload to tenant's R2 bucket at `exercises/{exerciseId}/video.{ext}`
- Generate thumbnail (or accept separate thumbnail upload)
- Update exercise record with `videoUrl` and `videoType: 'upload'`
- Serve videos via R2 public bucket or signed URLs

### E2. Progress photo upload

- `POST /v1/progress/{clientId}/photos` — accepts multipart form data
- Upload to tenant's R2 bucket at `clients/{clientId}/progress/{photoId}.{ext}`
- Store R2 URL in `progress_photos` table

### E3. Tenant branding assets

- `POST /v1/settings/logo` — upload tenant logo to R2
- Store URL in `tenant_settings.logoUrl`

---

## Phase F: Notifications

### F1. Email reminders

- Use Cloudflare Email Workers or a third-party service (Resend, Postmark)
- Scheduled worker runs hourly, queries sessions scheduled in next 24h that haven't been reminded
- Send appointment reminder emails to clients
- Track reminder sent status to avoid duplicates

### F2. SMS reminders (optional)

- Integrate with Twilio or similar SMS API
- Same scheduled worker pattern as email
- Only send if client has phone number and PT has SMS enabled

### F3. In-app notifications

- Add `notifications` table to tenant schema (userId, type, title, body, readAt, createdAt)
- Push notifications on: session booked/cancelled, new message, payment received, check-in due
- API endpoints: `GET /v1/notifications`, `PATCH /v1/notifications/{id}/read`

---

## Phase G: Production Infrastructure

### G1. Drizzle migrations

- Generate migration files from the Drizzle schemas for both control-plane and tenant D1s
- Create a tenant provisioning script that:
    1. Calls CF API to create D1 database
    2. Calls CF API to create R2 bucket
    3. Applies tenant migrations to the new D1
    4. Inserts tenant record into control plane
    5. Creates initial owner user in tenant D1

### G2. D1 dynamic access in production

- Replace the local dev workaround (shared D1) with CF D1 HTTP API for tenant databases
- Cache tenant DB connections to avoid repeated lookups
- Consider migrating to Workers for Platforms (WfP) when tenant count exceeds ~100

### G3. Custom domains (SSL for SaaS)

- Implement `POST /admin/tenants/{id}/custom-domain` — calls CF SSL for SaaS API
- Poll for certificate validation status
- Update `custom_domains` table with CF hostname ID and status

### G4. CI/CD

- Add GitHub Actions workflow for:
    - Lint + format check (`oxfmt --check && oxlint`)
    - Typecheck (`turbo run typecheck`)
    - Tests (`turbo run test`)
    - Deploy API worker (`wrangler deploy --cwd workers/pt-pro-hub-api`)
    - Deploy app worker (`wrangler deploy --cwd workers/pt-pro-hub-app`)
- Add deploy scripts to root `package.json`

---

## Phase H: Polish & Advanced Features

### H1. AI features (Workers AI)

- `POST /v1/ai/generate-workout` — generate workout program from client goals, fitness level, available equipment
- `POST /v1/ai/generate-meal-plan` — generate meal plan from macro targets and dietary preferences
- Use `@cloudflare/ai` binding with a suitable model (e.g. Llama)

### H2. Exercise seed data

- Create a seed script with 350+ exercises categorised by muscle group, equipment, difficulty
- Include YouTube video links for common exercises
- Run as part of tenant provisioning

### H3. Client import

- `POST /v1/clients/import` — accept CSV upload
- Parse CSV, validate rows, bulk insert clients
- Return import summary (created, skipped, errors)

### H4. Assessment templates

- Movement screen templates (overhead squat, single-leg stance, etc.)
- Body composition assessment forms
- Custom assessment builder (form fields → JSON schema)

### H5. PWA + mobile optimisation

- Add `manifest.json` for PWA support
- Responsive sidebar (collapsible on mobile)
- Touch-friendly workout builder
- Offline indicator
