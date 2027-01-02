# @nurodev/workers-utils

Utilities for Cloudflare Workers: `fetch` and `JSON.parse` wrappers that return a `Result` instead of throwing, a typed [LogTape](https://logtape.org) logger for Workers Logs, typed controllers for Queues and Cron Triggers, typed key-value storage and typed SQL for Durable Objects, and a function that posts an embed to a Discord webhook.

## Setup

```bash
pnpm add @nurodev/workers-utils better-result
```

`better-result` is a peer dependency. To use `logger`, also install `@logtape/logtape`. To work on the package inside this repository, run `pnpm install` at the repository root.

Import from a subpath: `discord`, `durable-kv`, `durable-orm`, `fetch`, `id`, `json`, `logger`, `queues`, or `scheduled`. The root export is empty. `queues` imports `cloudflare:workers`, so it runs only inside the Workers runtime.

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

## `DurableKV`

`DurableKV` gives a Durable Object typed access to its synchronous key-value storage, `ctx.storage.kv`. You declare each key with a schema, and every read returns a validated value. It needs a Durable Object that stores its data in SQLite.

```ts
import { DurableKV, defineKeys } from '@nurodev/workers-utils/durable-kv';
import { z } from 'zod';

const keys = defineKeys({
	presence: {
		prefix: 'presence:',
		schema: z.object({ status: z.string() }),
	},
	updatedAt: {
		key: 'updated-at',
		schema: z.date(),
	},
});

export class MyDurableObject extends DurableObject {
	private readonly kv = new DurableKV({
		keys,
		storage: this.ctx.storage,
	});

	public getPresence(userId: string) {
		const presence = this.kv.get.presence(userId);
		// Result<{ status: string } | undefined, DurableKVError>
		return presence.unwrapOr(undefined) ?? null;
	}
}
```

Every operation returns a `Result` and never throws. RPC cannot serialize a `Result`, so return its value from a method that a Worker calls.

### Keys

Each entry is one of two kinds:

| Kind       | Declared with | Stored key                | Use                   |
| ---------- | ------------- | ------------------------- | --------------------- |
| Single key | `key`         | The `key`                 | One value             |
| Key family | `prefix`      | The `prefix`, then the ID | One value for each ID |

The `key` or `prefix` is stored exactly as you write it. The `schema` is any [Standard Schema](https://standardschema.dev) that validates synchronously. To name a value type, use `InferValue<typeof keys, 'presence'>`.

These mistakes do not compile, because two entries would share a stored key or `list` would return values of another entry:

- A `key` or `prefix` that starts with `durable-orm:`, which is reserved.
- A `key` that starts with the `prefix` of a family.
- A `prefix` that starts with another `prefix`.
- A `key` that another entry has.

The compiler can check only a literal string, so check a `key` or `prefix` that you build at runtime yourself.

### Operations

```ts
kv.put.updatedAt(new Date());
kv.get.updatedAt(); // the value, or `undefined` when the key is missing
kv.delete.updatedAt(); // `true` when a value existed

kv.put.presence(userId, { status: 'online' });
kv.get.presence(userId);
kv.delete.presence(userId);
kv.list.presence({ limit: 10, reverse: true }); // [{ id, value }], in descending order of ID
```

- `list` exists only for a key family. `limit` and `reverse` are optional.
- Each operation is one storage call, so it takes part in a `transactionSync` around it. The transaction rolls back only when its callback throws, and an operation never throws. To roll back after an `Err`, check the `Result` and throw, for example with `panic` from `better-result`.

### Validation and errors

`get` and `list` validate each value that they read. One value that fails makes the whole `list` fail. `put` does not validate, so use a schema that accepts its own output. Otherwise you cannot read what you stored.

| Error                      | Cause                                                                                                                                                                  | Properties      |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `DurableKVValidationError` | A stored value failed its schema, or the schema threw or is asynchronous.                                                                                              | `key`, `issues` |
| `DurableKVStorageError`    | The storage call threw, for example because the value cannot be [cloned](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm). | `key`, `cause`  |

`key` is the full stored key, or the `prefix` when a `list` call threw.

`DurableKV` does not cover the asynchronous `ctx.storage.get()` and `ctx.storage.put()`, the Workers KV binding, or the migration of stored values. When the shape of a value changes, handle the old shape in the schema.

## `DurableORM`

`DurableORM` gives a Durable Object typed SQL from a schema written in code, with no build step. It needs a Durable Object that stores its data in SQLite.

```ts
import { DurableORM, defineSchema } from '@nurodev/workers-utils/durable-orm';

const schema = defineSchema({
	users: {
		createdAt: { default: () => new Date(), type: 'date' },
		email: { type: 'string', unique: true },
		id: { default: () => crypto.randomUUID(), primaryKey: true, type: 'string' },
		name: { optional: true, type: 'string' },
	},
});

export class MyDurableObject extends DurableObject {
	private readonly orm = new DurableORM({
		schema,
		storage: this.ctx.storage,
	});

	public listUsers() {
		const users = this.orm.query.users();
		// Result<Array<{ createdAt: Date; email: string; id: string; name: string | null }>, DurableORMError>
		return users.unwrapOr(null);
	}
}
```

Every operation returns a `Result` and never throws. RPC cannot serialize a `Result`, so return its value from a method that a Worker calls.

```ts
orm.create.users({ email: 'ada@example.com' }); // the stored row, with its defaults
orm.query.users({
	limit: 10,
	orderBy: [{ column: 'createdAt', direction: 'desc' }],
	where: { name: null },
});
orm.update.users({ set: { name: 'Ada' }, where: { email: 'ada@example.com' } }); // the updated rows
orm.delete.users({ where: { id } }); // the deleted rows
```

- `where` matches the rows that equal every value in it. `null` matches an empty column.
- `where` can compare a `json` column only with `null`. Any other value is an error, because equal JSON values can be stored as different text.
- `update` and `delete` need a `where`. `{}` matches every row. An `undefined` value is an error, so that a missing ID never matches every row.
- A key that the schema does not have is an error in `create`, `set`, and `where`. `create` and `set` ignore one whose value is `undefined`.
- `create`, `set`, and `where` read only the own properties of an object. They do not see a getter of a class.
- `update` leaves out each `undefined` value in `set`. With nothing left to set, it changes nothing and returns the rows that match.
- `orderBy` sorts by each entry in turn.
- For a join or any other statement, use `ctx.storage.sql`.
- To name a row type, use `InferRow<typeof schema, 'users'>`. For the values that `create` takes, use `InferCreate<typeof schema, 'users'>`.

A failed operation changes nothing and returns a `DurableORMQueryError`, with the `table` and the `cause`.

### Columns

| Option       | Effect                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`       | `boolean`, `date`, `json`, `number`, or `string`. Required.                                                                                                         |
| `optional`   | The column can hold `null`, and `create` can leave it out.                                                                                                          |
| `default`    | A value, or a function that runs on each `create`. `create` can leave the column out.                                                                               |
| `primaryKey` | Makes the column the primary key. A table can have one, and it cannot be `optional`.                                                                                |
| `unique`     | Adds a unique index.                                                                                                                                                |
| `index`      | Adds an index.                                                                                                                                                      |
| `schema`     | For `json` only. Types the column and validates each value that is read, with any [Standard Schema](https://standardschema.dev). Without it, the type is `unknown`. |

`create` and `update` read the written row back through the `schema` of each `json` column. When a value fails it, they return an error and store nothing. Use a schema that accepts its own output, because it validates what is stored each time a row is read. A literal `default` that the `schema` rejects blocks the migration.

The key `createdAt` becomes the column `created_at`. Two keys that become the same column, such as `userId` and `userID`, block the migration. Table names stay as you write them.

When you write your own SQL, use the stored form of each value:

| Type      | SQLite type       | Stored as                                |
| --------- | ----------------- | ---------------------------------------- |
| `boolean` | `BOOLEAN_INTEGER` | `1` or `0`                               |
| `date`    | `DATE_INTEGER`    | Milliseconds since 1970, as in `getTime` |
| `json`    | `JSON_TEXT`       | The output of `JSON.stringify`           |
| `number`  | `REAL`            | The number                               |
| `string`  | `TEXT`            | The string                               |

Each type has its own SQLite type, so that `DurableORM` can tell a `date` from a `boolean` when you change the `type` of a column. SQLite accepts any name, and stores the value as the `INTEGER` or `TEXT` inside it says. When you create a table with your own SQL, use these exact names. They do not work in a `STRICT` table.

A `null` is stored as SQL `NULL`. A required `json` column cannot hold that, so it stores a `null` that its `schema` allows as the JSON text `null`.

Some values have no stored form, so they are an error: `NaN`, an invalid date, and a string that is not [well-formed](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/String/isWellFormed), such as one that `slice` cut through an emoji. A `json` column can hold such a string.

### Migrations

Each time the object starts, the constructor compares the stored tables with the schema and adds what is missing: tables, columns, and indexes. It applies every change or none. `orm.migration` is a `Result` with the outcome.

Some changes are blocked, because they need a decision from you. `orm.migration` is then a `DurableORMMigrationError` whose `blocked` lists each column with the reason, and every operation returns the same error.

| Blocked change                                                                    | Fix                                                                                                                                                                                                                   |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A new required column with no default or a function default                       | Give it a literal `default`, which fills the existing rows, or make it `optional`.                                                                                                                                    |
| A new `unique` column with a literal `default`                                    | Remove `unique`, or make the column `optional` with no `default`. Every existing row would get the same value.                                                                                                        |
| A removed column that is required and has no literal `default`                    | Restore the column, or drop it with your own SQL. It stays in the storage, so every `create` would fail without a value for it.                                                                                       |
| A removed column that is `unique` or the primary key, and has a literal `default` | Restore the column. Otherwise drop its index with your own SQL, or [rebuild the table](#rebuild-a-table) for a primary key. The column stays in the storage, so the second `create` would store the same value again. |
| A different `type`, `optional`, or `primaryKey`                                   | Undo the change, or [rebuild the table](#rebuild-a-table).                                                                                                                                                            |
| A new primary key column                                                          | Undo the change, or [rebuild the table](#rebuild-a-table).                                                                                                                                                            |
| Two keys that become the same column                                              | Rename one of the keys.                                                                                                                                                                                               |
| A primary key that is `optional`                                                  | Remove one of the two. SQLite would let many rows hold `null` in it.                                                                                                                                                  |
| A literal `default` that cannot be stored, or that the `schema` rejects           | Change the `default`.                                                                                                                                                                                                 |
| A new index whose name another index has                                          | Run `DROP INDEX` with that name. This happens after you rename a column or a table, because SQLite keeps the names of its indexes.                                                                                    |

A new `unique` on an existing column is not blocked, but the migration fails when two rows hold the same value. `orm.migration` is then an error with an empty `blocked`, and its `cause` is the error from SQLite.

A migration never removes anything, so that the previous version of your code still works after a rollback:

- A table that you remove from the schema stays in the storage. So does a column that is `optional` or has a literal `default`, unless the table above blocks it. To remove one, run your own SQL.
- An index stays too, so a column that is no longer `unique` still rejects duplicates. To allow them, run `DROP INDEX "users__email__unique"`, with your own table and column.
- A rename is not detected. The new name counts as a new column without the old values, and the old name counts as a removed column. To keep the values, [rename the column](#rename-a-column) with your own SQL.

`DurableORM` recognises an index by what it covers, not by its name. An index of your own counts as `index` or `unique` when it covers exactly one column and every row, and so does a `UNIQUE` constraint. An index on several columns, on an expression, or with a `WHERE` does not count.

#### Rename a column

Run these steps with `ctx.storage.sql`, before you construct `DurableORM`. The constructor of the object runs on every start, so first check that the table still has the old column.

1. If the column has an index, drop the index, such as `DROP INDEX "users__email__unique"`. SQLite would keep its old name, which blocks a new indexed column called `email` later.
2. Run `ALTER TABLE users RENAME COLUMN email TO contact_email`.
3. Rename the key in the schema, such as `email` to `contactEmail`.
4. If you use `checkMigration`, rename the column in the snapshot file by hand.

`DurableORM` then creates the index again under its new name.

#### Drop a column

Run these steps with `ctx.storage.sql`, before you construct `DurableORM`. The constructor of the object runs on every start, so first check that the table still has the column.

1. If the column has an index, drop the index, such as `DROP INDEX "users__email__unique"`. SQLite cannot drop a column that has one.
2. Run `ALTER TABLE users DROP COLUMN email`.
3. If you use `checkMigration`, delete the column from the snapshot file by hand.

#### Rebuild a table

Run these steps with `ctx.storage.sql`, in one `ctx.storage.transactionSync`, before you construct `DurableORM`. The constructor of the object runs on every start, so first check that the table still has the old columns.

1. Rename the table, such as `ALTER TABLE items RENAME TO items_old`.
2. Create the table again under its own name, with the columns that the schema declares, such as `CREATE TABLE items (id REAL PRIMARY KEY NOT NULL, due_at DATE_INTEGER, title TEXT)`. Use the SQLite types from [Columns](#columns), and add `NOT NULL` to each column that is not `optional`. Give a column with a literal `default` the same `DEFAULT`.
3. Copy the rows, such as `INSERT INTO items (id, due_at, title) SELECT id, due_at, title FROM items_old`. If the `type` of a column changed, convert its values to the new stored form.
4. Drop the old table with `DROP TABLE items_old`. Until you do, it keeps the names of its indexes, and the migration is blocked.
5. If you use `checkMigration`, delete the table from the snapshot file by hand, and run the test with `-u`. The check then adds the table as the schema declares it.

`DurableORM` then creates the indexes of the new table.

### Check a schema change in a test

`checkMigration` tells you, without an object, whether a schema has a change that is blocked for an object of an earlier version. Call it in a test, so that a blocked change fails before a deploy.

It compares the schema with a snapshot, which is a JSON file that lists every state that an object can hold each column in. Create the file with `{}` in it, and commit it.

```ts
import { checkMigration } from '@nurodev/workers-utils/durable-orm';

import { schema } from '../src/schema.ts';
import snapshot from './schema.snapshot.json';

it('migrates from the last schema', async ({ expect }) => {
	const next = checkMigration({ from: snapshot, to: schema });

	expect(next.isOk()).toBe(true);
	await expect(
		`${JSON.stringify(next.unwrapOr(null), null, '\t')}\n`,
	).toMatchFileSnapshot('./schema.snapshot.json');
});
```

- When the schema has a blocked change, `next` is a `DurableORMMigrationError` that lists the blocked columns, and the test fails.
- When the schema has a change that migrates, the test fails because the file is out of date. Run the test with `-u` to update the file, and commit it. The diff of the file shows the states that the change adds.
- The snapshot keeps every earlier state, and every table and column that you remove from the schema, because objects still hold them.
- After your own SQL changes a table, edit the snapshot to match. For a column that you dropped, delete its entry. For an index that you dropped, set `index` or `unique` to `false` in each state of the column.

The check cannot see the rows of an object, or the names of its indexes. It passes a new `unique` on an existing column, and that migration fails on an object that holds duplicates. It also passes a new index whose name another index has.

Each object migrates when it next starts, so objects of one class can hold the same column in different states. The check tries the schema on each state, and is blocked when one of them is. In this snapshot, `status` is a column that was added after the table:

```json
{
	"items": {
		"id": [
			{
				"index": false,
				"notNull": true,
				"primaryKey": true,
				"sqlDefault": null,
				"sqlType": "REAL",
				"unique": false
			}
		],
		"status": [
			null,
			{
				"index": true,
				"notNull": true,
				"primaryKey": false,
				"sqlDefault": "'open'",
				"sqlType": "TEXT",
				"unique": false
			}
		]
	}
}
```

- `null` is a table that does not have the column. Its object has not started since you added the column, or was created while the schema did not have it. `DurableORM` must still be able to add the column there, so keep it `optional` or keep its literal `default`.
- `sqlDefault` is the literal `default` that the column was stored with, as SQL. SQLite cannot change it later, so a new `default` adds a state.
- `sqlType` is the SQLite type from [Columns](#columns), which tells the `type` of the column.
- `index` and `unique` tell whether the column has that index.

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
