# @nurodev/workers-utils

Utilities for Cloudflare Workers: `fetch` and `JSON.parse` wrappers that return a `Result` instead of throwing, a typed [LogTape](https://logtape.org) logger for Workers Logs, typed controllers for Queues and Cron Triggers, and a function that posts an embed to a Discord webhook.

## Setup

```bash
pnpm add @nurodev/workers-utils better-result
```

`better-result` is a peer dependency. To use `logger`, also install `@logtape/logtape`. To work on the package inside this repository, run `pnpm install` at the repository root.

Import from a subpath: `discord`, `fetch`, `id`, `json`, `logger`, `queues`, or `scheduled`. The root export is empty. `queues` imports `cloudflare:workers`, so it runs only inside the Workers runtime.

## `postEmbed`

`postEmbed` posts one embed to a Discord webhook and never throws.

```ts
import { postEmbed } from '@nurodev/workers-utils/discord';
import type { APIEmbed } from 'discord-api-types/v10';

const embed: APIEmbed & { title: string } = {
	color: 0x57f287,
	title: 'my-worker deployed',
};
const posted = await postEmbed(env.DISCORD_WEBHOOK_URL, embed);
if (posted.isErr()) logger.error(posted.error.message); // 'Discord did not accept "my-worker deployed": HTTP 429'
```

The embed needs a `title`, which names it in the error. The package does not know the other fields, so type the embed with `APIEmbed` from [`discord-api-types`](https://github.com/discordjs/discord-api-types) and pass it as a variable. The request waits for Discord to save the message, and times out after 10 seconds.

A failure resolves to a `DiscordPostError`. Its message has the HTTP status but leaves out the webhook URL, so it is safe to log. `isPermanent` is `true` when Discord refused the post with a `4xx` status other than `408` or `429`, so do not retry it.

## `safeFetch`

`safeFetch` takes the same arguments as `fetch` and never throws. Every failure resolves to a tagged error inside a `Result`.

```ts
import { safeFetch } from '@nurodev/workers-utils/fetch';
import { z } from 'zod';

const result = await safeFetch('https://api.example.com/me', {
	schema: z.object({ id: z.string(), name: z.string() }),
	timeout: 5_000,
});
if (result.isErr()) return result.error._tag; // 'HttpError' | 'NetworkError' | ...
result.value.name; // string
```

`acceptStatus` decides which statuses succeed, `as` picks how the body is read, `schema` validates it with any [Standard Schema](https://standardschema.dev), and `timeout` aborts the request. The error union lists only the errors the options can produce.

Before you retry a failure, pass it to `isPermanentHttpError`. It returns `true` for an `HttpError` with a `4xx` status other than `408` or `429`, which the same request can never get past.

## `createIdFactory`

`createIdFactory` builds a prefixed ID generator and verifier for each kind, on [nanoid](https://github.com/ai/nanoid)'s `customAlphabet`.

```ts
import { createIdFactory } from '@nurodev/workers-utils/id';

const ids = createIdFactory({
	project: { prefix: 'prj' },
	user: { len: 16, prefix: 'usr' },
});

ids.project.generate(); // 'prj_fKusuLcXQZij5x7URG98aP2z', typed `prj_${string}`
ids.user.verify(projectId); // false, and narrows to `usr_${string}` when true
```

`len` defaults to 24. The alphabet leaves out `0`, `O`, `I`, and `l`.

## `safeJsonParse`

```ts
import { safeJsonParse } from '@nurodev/workers-utils/json';

const user = safeJsonParse(text, z.object({ id: z.string() }));
// Result<{ id: string }, JsonParseError | JsonValidationError>
```

The schema is optional and must validate synchronously.

## `createLogger`

`createLogger` configures LogTape to write to Workers Logs and returns a typed tree of loggers. Call it at module scope.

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

- Each record is one object, so Workers Logs indexes its properties as fields. An `Error` property keeps its `name`, `message`, `stack`, and `cause`.
- Every node is a LogTape `Logger`, so `with` and `getChild` work. A later call replaces the configuration, so hot reload keeps working.
- To add a request ID to every record in a request, pass `contextLocalStorage: new AsyncLocalStorage()` and use LogTape's `withContext`. This needs a compatibility date of `2026-08-04` or later.
- For your own LogTape configuration, pass `getWorkersLogsSink()` to `configureSync` instead.

## `QueueController`

`QueueController` routes each Queue message to the handler registered for its `type`, and validates the payload when the handler has a schema.

```ts
import { QueueController } from '@nurodev/workers-utils/queues';

const queue = new QueueController('MY_QUEUE', { logger: logger.queue })
	.handler('pruneCache', async ({ env }) => {
		await env.CACHE.delete('key');
	})
	.handler('sendEmail', z.object({ to: z.string() }), async ({ payload }) => {
		await sendEmail(payload.to);
	});

export default { queue: queue.queue } satisfies ExportedHandler<Env>;

await queue.send.sendEmail({ to: 'a@example.com' }, { delaySeconds: 60 });
```

A message is acked once its handler resolves, and retried when the handler returns an `Err` or throws, the payload fails validation, or no handler matches its type. The first retry comes after 30 seconds, and each later one waits twice as long as the one before, up to 15 minutes. Retries are reported to `logger`, which defaults to `console`. `send` and `batch` produce messages, with one typed method per registered type.

In a Worker that only consumes its queue, pass `null` instead of a binding.

## `ScheduleController`

`ScheduleController` routes each Cron Trigger to the handlers registered for its exact cron expression. Handlers for the same expression run in parallel.

```ts
import { ScheduleController } from '@nurodev/workers-utils/scheduled';

const schedule = new ScheduleController().task('0 0 * * *', async ({ env }) => {
	await env.WORKFLOWS.create({ id: 'nightly' });
});

export default { scheduled: schedule.scheduled } satisfies ExportedHandler<Env>;
```

Each expression must also be listed in the Worker's cron triggers. `createTask` types a handler defined apart from the controller.
