# CLAUDE.md

## Overview

Shared Drizzle ORM schemas for the PT Pro Hub multi-tenant SaaS. Two separate schema sets:

- **Control plane** (`./control-plane`): Tenant registry, custom domains
- **Tenant** (`./tenant`): All domain tables for a single PT tenant (32 tables)

## Commands

| Command             | Description              |
| ------------------- | ------------------------ |
| `bun run build`     | Build with tsdown        |
| `bun run dev`       | Watch mode               |
| `bun run typecheck` | TypeScript type checking |

## Entry Points

| Import                               | Contents                               |
| ------------------------------------ | -------------------------------------- |
| `@pt-pro-hub/database`               | Everything                             |
| `@pt-pro-hub/database/control-plane` | `tenants`, `customDomains` + relations |
| `@pt-pro-hub/database/tenant`        | All 32 tenant tables + relations       |
| `@pt-pro-hub/database/enums`         | All enum constants + types             |
| `@pt-pro-hub/database/types`         | Drizzle-inferred Select/Insert types   |

## Tenant Tables (32)

Auth: `user`, `session`, `account`, `verification`, `passkey`, `twoFactor`
Clients: `clients`
Exercises: `exercises`
Workouts: `workouts`, `workoutSections`, `workoutExercises`
Sessions: `sessions`, `sessionAttendees`
Nutrition: `macroTargets`, `dailyMacroLogs`, `mealPlans`, `meals`, `mealItems`, `supplements`
Progress: `bodyMeasurements`, `progressPhotos`, `exerciseLogs`, `personalRecords`
Habits: `habits`, `habitLogs`
Payments: `paymentPlans`, `invoices`
Messages: `conversations`, `conversationParticipants`, `messages`
Notifications: `notifications`
Settings: `tenantSettings`

## Patterns

- Timestamps use `integer('col', { mode: 'timestamp' })` with `$defaultFn(() => new Date())`
- IDs are `text('id').primaryKey()` (nanoid with prefix, generated at insert time)
- Relations defined in same file as tables, exported alongside them
- Properties sorted alphabetically within each table definition
