# API

## What it does

Type-safe scheduling utility for Cloudflare Workers. Wraps the raw `scheduled` handler in a fluent `ScheduleController` that maps cron expressions to handler functions, and provides a `createTask` identity helper for type inference. Zero runtime dependencies; ESM only.

## Exports

From `@nurodev/worker-utils` (re-exported from `~/schedule-controller`):

- `ScheduleController<E = Cloudflare.Env>` — class with:
    - `task(schedule: string, handler: ScheduleHandler<E>): this` — register a handler for a cron expression (chainable; multiple handlers per schedule run in parallel).
    - `scheduled: ExportedHandlerScheduledHandler<E>` — getter producing a Cloudflare Workers `scheduled` handler. Matches `controller.cron` exactly against registered schedules; logs `console.warn` and no-ops on miss.
- `createTask<E = Cloudflare.Env>(handler): ScheduleHandler<E>` — identity function for inference.
- `type ScheduleHandler<E = Cloudflare.Env>` — `(context: ScheduleHandlerContext<E>) => void | Promise<void>`.
- `type ScheduleHandlerContext<E = Cloudflare.Env>` — `{ controller: ScheduledController; env: E; executionCtx: ExecutionContext }`.

## Intended consumers

In-monorepo workers that use cron triggers:

- `workers/valor` — hourly `0 * * * *` schedule dispatching `scheduleMatches()`.
- `workers/foundation` — uses `ScheduleController` in `src/scheduled.ts`.

## Usage example

From `workers/valor/src/scheduled.ts`:

```ts
import { ScheduleController } from '@nurodev/worker-utils';
import { scheduleMatches } from '~/utils/matches';

export const scheduled = new ScheduleController()
	//
	.task('0 * * * *', async () => {
		await scheduleMatches();
	});
```

Wired into the worker's default export via `scheduled: app.scheduled`.

## Build output

- Built with `tsdown` (config in `tsdown.config.ts`).
- ESM only (`format: 'esm'`), `dts: true`, single entry `src/index.ts` → `dist/index.mjs` + `.d.ts`.
- `cloudflare:workers` is in `deps.neverBundle`.
- `package.json#exports` exposes `.` and `./package.json`.
