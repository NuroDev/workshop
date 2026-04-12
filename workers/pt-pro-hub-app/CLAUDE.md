# CLAUDE.md

This file provides guidance to Claude Code when working with code in this worker.

## Overview

**PT Pro Hub App** is the TanStack Start + React frontend for the PT Pro Hub SaaS platform. It runs as a Cloudflare Worker with SSR and calls the `pt-pro-hub-api` worker for data.

- **Framework**: TanStack Start (`@tanstack/react-start`) with TanStack Router
- **Build**: Vite 8 with `@cloudflare/vite-plugin`
- **Styling**: Tailwind CSS v4 with semantic design tokens and dark mode
- **Auth**: Better Auth with email/password, passkeys, and 2FA
- **UI**: Base UI (`@base-ui/react`) + Lucide icons

## Commands

| Command              | Description                                |
| -------------------- | ------------------------------------------ |
| `bun run build`      | Production build via Vite                  |
| `bun run cf-typegen` | Regenerate `worker-configuration.d.ts`     |
| `bun run deploy`     | Deploy to Cloudflare Workers               |
| `bun run dev`        | Start dev server                           |
| `bun run typecheck`  | TypeScript type checking                   |

Run `bun run check`, `bun run format`, and `bun run lint` from the **monorepo root**.

## Architecture

### Vite Plugin Order (Critical)

`cloudflare()` → `tanstackStart()` → `react()` → `tailwindcss()`

### Routes Structure

- `__root.tsx` — root layout, loads session in `beforeLoad`, applies theme
- `index.tsx` — landing page
- `login.tsx` — login form (wired to Better Auth `signIn.email()`)
- `register.tsx` — registration form (wired to `signUp.email()`)
- `_protected.tsx` — protected layout, redirects to `/login` when no session, sidebar nav
- `_protected/dashboard.tsx` — stats overview
- `_protected/clients/` — client list + detail pages
- `_protected/exercises/` — exercise library
- `_protected/workouts/` — workout list
- `_protected/sessions/` — session list
- `api/auth/$.ts` — catch-all for Better Auth

### Server Functions

In `src/actions/`, each file exports server functions that call the API worker:
- `auth.action.ts` — `getSession`, `ensureSession`
- `clients.action.ts` — `listClients`, `getClient`, `createClient`, `updateClient`, `archiveClient`
- `exercises.action.ts` — `listExercises`, `getExercise`, `createExercise`
- `workouts.action.ts` — `listWorkouts`, `getWorkout`, `createWorkout`, `duplicateWorkout`
- `sessions.action.ts` — `listSessions`, `getSessionById`, `createSession`, `updateSession`

### API Client

`src/lib/api.ts` — server-side fetch wrapper that calls `pt-pro-hub-api` with tenant slug header.

### Theme

Class-based dark mode on `<html>`. Inline `<script>` in `__root.tsx` prevents FOUC. Tailwind v4 uses `@theme` for semantic tokens (`bg-surface`, `text-text-primary`, `text-accent`, etc.).

## Cloudflare Bindings

- `DB` — D1 database (used by Better Auth for session/user tables)
- `API_BASE_URL` — URL of the pt-pro-hub-api worker
- `BETTER_AUTH_URL` — Base URL for auth (cookie domain)
- `BETTER_AUTH_SECRET` — Auth secret

## Path Alias

`~/*` maps to `./src/*`.

## Key Patterns

- **Route loaders**: Use `loader` in route config to call server functions, access via `Route.useLoaderData()`
- **Auth context**: Session loaded in `__root.tsx` `beforeLoad`, accessed via `Route.useRouteContext()` in protected routes
- **No skeleton loaders**: User preference — avoid loading skeleton UI
- **Base UI imports**: Use lowercase paths like `@base-ui/react/button`
