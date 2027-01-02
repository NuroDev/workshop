import { Result } from 'better-result';
import { runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import { DurableORM, checkMigration, defineSchema } from '#/durable-orm.ts';
import type {
	DurableORMError,
	DurableORMMigrationError,
	Schema,
	SchemaSnapshot,
} from '#/durable-orm.ts';
import { getError } from '#/tests/helpers.ts';

export const CREATED_AT = new Date('2026-01-02T03:04:05.678Z');

export const USERS = defineSchema({
	users: {
		createdAt: {
			default: () => CREATED_AT,
			type: 'date',
		},
		email: {
			type: 'string',
			unique: true,
		},
		id: {
			default: () => crypto.randomUUID(),
			primaryKey: true,
			type: 'string',
		},
		name: {
			optional: true,
			type: 'string',
		},
	},
});

export const TASKS = defineSchema({
	tasks: {
		id: {
			primaryKey: true,
			type: 'number',
		},
		owner: {
			optional: true,
			type: 'string',
		},
		title: {
			type: 'string',
		},
	},
});

export const VALUES = defineSchema({
	values: {
		data: {
			optional: true,
			type: 'json',
		},
		dueAt: {
			optional: true,
			type: 'date',
		},
		id: {
			primaryKey: true,
			type: 'number',
		},
		isActive: {
			optional: true,
			type: 'boolean',
		},
		label: {
			optional: true,
			type: 'string',
		},
		score: {
			optional: true,
			type: 'number',
		},
	},
});

export const PROFILES = defineSchema({
	profiles: {
		id: {
			primaryKey: true,
			type: 'number',
		},
		settings: {
			schema: z.object({
				theme: z.string(),
			}),
			type: 'json',
		},
	},
});

export const ITEMS = defineSchema({
	items: {
		id: {
			primaryKey: true,
			type: 'number',
		},
		title: {
			type: 'string',
		},
	},
});

export const UNIQUE_ITEMS = defineSchema({
	items: {
		...ITEMS.items,
		title: {
			...ITEMS.items.title,
			unique: true,
		},
	},
});

/**
 * Returns {@link ITEMS} with `status` as one more column.
 */
export function withStatus(status: Schema[string][string]): Schema {
	return {
		items: {
			...ITEMS.items,
			status,
		},
	};
}

/**
 * Runs `callback` with the storage of a new object, under a name no other test uses.
 */
export async function withStorage(
	callback: (storage: DurableObjectStorage) => void,
): Promise<void> {
	const stub = env.SQLITE_OBJECT.getByName(crypto.randomUUID());
	await runInDurableObject(stub, (_, { storage }) => {
		callback(storage);
	});
}

/**
 * Runs `statement` on the storage directly, and returns the rows as SQLite stores them.
 */
export function readRaw(
	storage: DurableObjectStorage,
	statement: string,
): Array<Record<string, SqlStorageValue>> {
	return storage.sql.exec(statement).toArray();
}

/**
 * Returns the names of the columns that `table` holds in the storage.
 */
export function readColumnNames(
	storage: DurableObjectStorage,
	table: string,
): Array<SqlStorageValue> {
	return storage.sql
		.exec<{ name: string }>('SELECT name FROM pragma_table_info(?)', table)
		.toArray()
		.map(({ name }) => name);
}

/**
 * Returns the names of the indexes that a `CREATE INDEX` statement made.
 */
export function readIndexNames(storage: DurableObjectStorage): Array<unknown> {
	return readRaw(
		storage,
		"SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name",
	).map(({ name }) => name);
}

/**
 * Creates the `tasks` table with three rows, and returns its ORM.
 */
export function createTasks(storage: DurableObjectStorage): DurableORM<typeof TASKS> {
	const orm = new DurableORM({
		schema: TASKS,
		storage,
	});
	orm.create.tasks({
		id: 1,
		owner: 'ada',
		title: 'b',
	});
	orm.create.tasks({
		id: 2,
		title: 'a',
	});
	orm.create.tasks({
		id: 3,
		title: 'b',
	});

	return orm;
}

/**
 * Creates the `items` table with one row.
 */
export function createItems(storage: DurableObjectStorage): void {
	new DurableORM({
		schema: ITEMS,
		storage,
	}).create.items({
		id: 1,
		title: 'first',
	});
}

/**
 * Creates the `items` table with one row, and a unique index on `title`.
 */
export function createUniqueItems(storage: DurableObjectStorage): void {
	createItems(storage);
	startVersions(storage, [UNIQUE_ITEMS]);
}

/**
 * Creates two items with the same title under {@link UNIQUE_ITEMS}, and returns whether
 * each was stored.
 */
export function tryCreateDuplicates(storage: DurableObjectStorage): Array<boolean> {
	const orm = new DurableORM({
		schema: UNIQUE_ITEMS,
		storage,
	});

	return [1, 2].map((itemId) =>
		orm.create
			.items({
				id: itemId,
				title: 'same',
			})
			.isOk(),
	);
}

/**
 * Returns the `id` of each row in `result`, or `null` for an `Err`.
 */
export function readIds(
	result: Result<Array<{ id: number }>, DurableORMError>,
): Array<number> | null {
	return result.map((rows) => rows.map(({ id }) => id)).unwrapOr(null);
}

/**
 * Checks each version of a schema against the snapshot of the one before, and stops at
 * the first that is blocked.
 */
export function checkVersions(
	versions: ReadonlyArray<Schema>,
): Result<SchemaSnapshot, DurableORMMigrationError> {
	return versions.reduce<Result<SchemaSnapshot, DurableORMMigrationError>>(
		(previous, to) =>
			previous.andThen((from) =>
				checkMigration({
					from,
					to,
				}),
			),
		Result.ok({}),
	);
}

/**
 * Starts one object with each version of a schema in turn, and returns the outcome of the
 * last.
 */
export function startVersions(
	storage: DurableObjectStorage,
	versions: ReadonlyArray<Schema>,
): Result<void, DurableORMMigrationError> {
	return versions.reduce<Result<void, DurableORMMigrationError>>(
		(_, schema) =>
			new DurableORM({
				schema,
				storage,
			}).migration,
		Result.ok(),
	);
}

/**
 * Returns the columns that block a migration, such as `items.title`, and none for an
 * `Ok`.
 */
export function readBlocked(
	result: Result<unknown, DurableORMMigrationError>,
): Array<string> {
	return (getError(result)?.blocked ?? []).map(
		({ column, table }) => `${table}.${column}`,
	);
}
