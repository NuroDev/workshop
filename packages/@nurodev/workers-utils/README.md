# @nurodev/workers-utils

Utilities for Cloudflare Workers: `fetch` and `JSON.parse` wrappers that return a `Result` instead of throwing, typed controllers for Queues and Cron Triggers, and a [LogTape](https://logtape.org) sink for Workers Logs.

## Setup

```bash
pnpm add @nurodev/workers-utils better-result
```

`better-result` is a peer dependency. To use `logger`, also install the `@logtape/logtape` peer dependency. To work on the package inside this repository, run `pnpm install` at the repository root.

## Exports

| Export                             | Contents                                                              |
| ---------------------------------- | --------------------------------------------------------------------- |
| `@nurodev/workers-utils/fetch`     | `safeFetch`, and the tagged errors it returns                         |
| `@nurodev/workers-utils/json`      | `safeJsonParse`, and the tagged errors it returns                     |
| `@nurodev/workers-utils/logger`    | `createLogger` and `getWorkersLogsSink`, for LogTape and Workers Logs |
| `@nurodev/workers-utils/queues`    | `QueueController`, for typed Queue producers and consumers            |
| `@nurodev/workers-utils/scheduled` | `ScheduleController` and `createTask`, for Cron Trigger handlers      |

The root export `@nurodev/workers-utils` is empty. Import from a subpath.

`queues` imports `cloudflare:workers`, so it runs only inside the Workers runtime. `fetch`, `json`, `logger`, and `scheduled` run anywhere.

## Usage

`safeFetch`, `safeJsonParse`, and `QueueController` accept any [Standard Schema](https://standardschema.dev) validator, such as a Zod schema.

### `safeFetch`

`safeFetch` takes the same arguments as `fetch` and never throws. Every failure resolves to a tagged error inside a `Result`.

```ts
import { safeFetch } from '@nurodev/workers-utils/fetch';
import { matchError } from 'better-result';
import { z } from 'zod';

const result = await safeFetch('https://api.example.com/me', {
	schema: z.object({ id: z.string(), name: z.string() }),
	timeout: 5_000,
});
if (result.isErr()) {
	return matchError(result.error, {
		HttpError: (error) => `Server said ${error.status}`,
		NetworkError: (error) => `Offline: ${error.message}`,
		ParseError: (error) => `Bad body: ${error.message}`,
		TimeoutError: (error) => `Timed out after ${error.timeoutMs}ms`,
		ValidationError: (error) => `Unexpected shape: ${error.message}`,
	});
}

result.value.name; // string
```

On top of `RequestInit`, the options are:

| Option         | Effect                                                                                         |
| -------------- | ---------------------------------------------------------------------------------------------- |
| `acceptStatus` | Decides which statuses succeed. Defaults to 2xx. Any other status returns `HttpError`.         |
| `as`           | Reads the body with `arrayBuffer`, `blob`, `formData`, `json`, or `text`.                      |
| `schema`       | Validates the body, read as JSON unless `as` says otherwise.                                   |
| `timeout`      | Aborts after this many milliseconds with `TimeoutError`. A caller `signal` gives `AbortError`. |

Without `as` or `schema`, the value is the `Response`. The error union lists only the errors the options can produce: `TimeoutError` appears only when `timeout` is set, for example. Pass the options as an object literal to get the narrowest type. A `HttpError` holds the `Response` with its body unread.

### `safeJsonParse`

```ts
import { safeJsonParse } from '@nurodev/workers-utils/json';

const value = safeJsonParse(text);
// Result<unknown, JsonParseError>

const user = safeJsonParse(text, z.object({ id: z.string() }));
// Result<{ id: string }, JsonParseError | JsonValidationError>
```

The schema must validate synchronously. A schema that returns a `Promise` gives `JsonValidationError`.

### `createLogger`

`createLogger` configures [LogTape](https://logtape.org) to write to Workers Logs and returns a typed tree of loggers. Each record is logged as one object, so Workers Logs indexes its properties as fields. Call it at module scope.

```ts
import { createLogger } from '@nurodev/workers-utils/logger';

export const logger = createLogger({
	category: 'my-worker',
	loggers: { catalog: { digest: {} }, router: {} },
	lowestLevel: 'info',
});

logger.catalog.digest.warn('Cache failed for {device}', { device: 'ds920' });
// { category: 'my-worker.catalog.digest', device: 'ds920', message: 'Cache failed for ds920' }
```

Every node is a LogTape `Logger`, so `with` and `getChild` still work. A child named after a `Logger` member, such as `info`, is a type error. A later call replaces the configuration, so a dev server's hot reload keeps working. An `Error` property is logged with its `name`, `message`, `stack`, and `cause`. For a custom LogTape configuration, pass `getWorkersLogsSink()` to `configureSync` as a sink instead.

To add a request ID or other context to every record logged during a request, pass `contextLocalStorage: new AsyncLocalStorage()` and wrap the request in LogTape's `withContext`, or use `@logtape/hono`. `AsyncLocalStorage` needs a compatibility date of `2026-08-04` or later, or the `nodejs_als` flag on older dates.

The sink is synchronous, so nothing needs flushing before the request ends.

### `QueueController`

`QueueController` routes each Queue message to the handler registered for its `type`, and validates the payload when the handler has a schema. Pass the name of the Queue binding.

```ts
import { QueueController } from '@nurodev/workers-utils/queues';
import { z } from 'zod';

const queue = new QueueController('MY_QUEUE')
	.handler('pruneCache', async ({ env }) => {
		await env.CACHE.delete('key');
	})
	.handler('sendEmail', z.object({ to: z.string() }), async ({ payload }) => {
		await sendEmail(payload.to);
	});

export default {
	queue: queue.queue,
} satisfies ExportedHandler<Env>;
```

The same instance produces messages, with one typed method per registered type:

```ts
await queue.send.pruneCache();
await queue.send.sendEmail({ to: 'a@example.com' }, { delaySeconds: 60 });
await queue.batch.sendEmail([
	{ payload: { to: 'a@example.com' } },
	{ payload: { to: 'b@example.com' } },
]);
```

A message is acked once its handler resolves. It is retried after 30 seconds when the handler throws, the payload fails validation, or no handler matches its type.

### `ScheduleController`

`ScheduleController` routes each Cron Trigger to the handlers registered for its exact cron expression. Handlers for the same expression run in parallel.

```ts
import { ScheduleController } from '@nurodev/workers-utils/scheduled';

const schedule = new ScheduleController()
	.task('0 0 * * *', async ({ env }) => {
		await env.WORKFLOWS.create({ id: 'nightly' });
	})
	.task('*/30 * * * *', async ({ controller }) => {
		console.info(`Triggered at ${controller.scheduledTime}`);
	});

export default {
	scheduled: schedule.scheduled,
} satisfies ExportedHandler<Env>;
```

Each expression must also be listed in the Worker's cron triggers. A trigger with no registered handler does nothing. `createTask` types a handler defined apart from the controller.
