import { Result } from 'better-result';

import { DurableORMMigrationError } from '#/durable-orm/errors.ts';
import type { BlockedColumn } from '#/durable-orm/errors.ts';
import { defineTables, quoteIdentifier, toIndexName } from '#/durable-orm/schema.ts';
import type {
	ColumnDefinition,
	IndexDefinition,
	Schema,
	TableDefinition,
} from '#/durable-orm/schema.ts';

const FINGERPRINT_KEY = 'durable-orm:schema';

interface StoredColumn {
	/**
	 * Whether the column has a SQL default in every table that holds it.
	 */
	alwaysHadDefault: boolean;
	/**
	 * Whether the column has a SQL default in a table of at least one version. It differs
	 * from `alwaysHadDefault` only in a snapshot, because SQLite cannot change a
	 * default.
	 */
	everHadDefault: boolean;
	/**
	 * Whether some object can hold the table without the column, because it never started
	 * with a version of the schema that has both. Always `false` for the column of a real
	 * table.
	 */
	mayBeMissing: boolean;
	notNull: boolean;
	primaryKey: boolean;
	sqlType: string;
}

interface StoredTable {
	columns: ReadonlyMap<string, StoredColumn>;
	indexes: ReadonlySet<string>;
}

interface TableSnapshot {
	columns: Readonly<Record<string, StoredColumn>>;
	/**
	 * The column of each index by the name of the index, such as `email UNIQUE`.
	 */
	indexes: Readonly<Record<string, string>>;
}

/**
 * The tables that the objects of a class hold, by name. Keep it in a file beside your
 * tests, and let {@link checkMigration} update it.
 */
export type SchemaSnapshot = Readonly<Record<string, TableSnapshot>>;

type Step =
	| {
			blocked: BlockedColumn;
			kind: 'blocked';
	  }
	| {
			column: ColumnDefinition;
			kind: 'addColumn';
			table: string;
	  }
	| {
			index: IndexDefinition;
			kind: 'createIndex';
			table: string;
	  }
	| {
			kind: 'createTable';
			table: TableDefinition;
	  };

type ApplicableStep = Exclude<Step, { kind: 'blocked' }>;

function declareColumn(
	column: Pick<StoredColumn, 'notNull' | 'primaryKey' | 'sqlType'>,
): string {
	return `${column.sqlType}${column.primaryKey ? ' PRIMARY KEY' : ''}${column.notNull ? ' NOT NULL' : ''}`;
}

function readTable(sql: SqlStorage, table: string): StoredTable | null {
	const columns = sql
		.exec<{
			dflt_value: string | null;
			name: string;
			notnull: number;
			pk: number;
			type: string;
		}>(
			'SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info(?)',
			table,
		)
		.toArray();
	if (columns.length === 0) return null;

	const indexes = sql
		.exec<{ name: string }>(
			"SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = ?",
			table,
		)
		.toArray();

	return {
		columns: new Map(
			columns.map((column) => [
				column.name,
				{
					alwaysHadDefault: column.dflt_value !== null,
					everHadDefault: column.dflt_value !== null,
					mayBeMissing: false,
					notNull: column.notnull === 1,
					primaryKey: column.pk > 0,
					sqlType: column.type,
				},
			]),
		),
		indexes: new Set(indexes.map((index) => index.name)),
	};
}

function block(table: string, column: string, reason: string): Step {
	return {
		blocked: {
			column,
			reason,
			table,
		},
		kind: 'blocked',
	};
}

function findAddBlocker(
	{ name, notNull, primaryKey, sqlDefault }: ColumnDefinition,
	indexes: ReadonlyArray<IndexDefinition>,
): string | null {
	if (primaryKey) {
		return `is a new primary key, which SQLite cannot add to an existing table. Undo the change, or rebuild the table with your own SQL`;
	}
	if (sqlDefault === null) {
		return notNull
			? `is new and required, so it needs a literal \`default\` or \`optional: true\` for the rows that already exist`
			: null;
	}

	return indexes.some((index) => index.column === name && index.unique)
		? `is new and \`unique\`, but its literal \`default\` would give every row that already exists the same value. Remove \`unique\`, or make it \`optional\` with no literal \`default\``
		: null;
}

function findBlocker(
	column: ColumnDefinition,
	indexes: ReadonlyArray<IndexDefinition>,
	stored: StoredColumn | undefined,
): string | null {
	if (!stored) return findAddBlocker(column, indexes);

	const from = declareColumn(stored);
	const to = declareColumn(column);
	if (from !== to) {
		return `is stored as ${from}, but the schema declares ${to}. Undo the change, or rebuild the table with your own SQL`;
	}
	if (!stored.mayBeMissing) return null;

	const reason = findAddBlocker(column, indexes);
	return reason === null
		? null
		: `is not in every object that has the table, because it was added later or removed for a time. In the other objects it ${reason}`;
}

function diffColumn(
	{ indexes, name: table }: TableDefinition,
	column: ColumnDefinition,
	stored: StoredColumn | undefined,
): Array<Step> {
	const reason = findBlocker(column, indexes, stored);
	if (reason !== null) return [block(table, column.name, reason)];
	if (stored) return [];

	return [
		{
			column,
			kind: 'addColumn',
			table,
		},
	];
}

function findRemovalBlocker(
	{ alwaysHadDefault, everHadDefault, notNull }: StoredColumn,
	isUnique: boolean,
): string | null {
	if (notNull && !alwaysHadDefault) {
		return `is not in the schema, but it is stored as required and without a SQL default, so every \`create\` would fail. Restore the column, or drop it with your own SQL before you construct \`DurableORM\``;
	}
	if (isUnique && everHadDefault) {
		return `is not in the schema, but it is stored with a SQL default and a unique index, so the second \`create\` would fail. Restore the column, or drop its index with your own SQL before you construct \`DurableORM\``;
	}

	return null;
}

/**
 * `create` writes only the columns of the schema, so SQLite fills every other column of
 * the table, and a removed column must accept what SQLite fills in.
 */
function diffRemovals(stored: StoredTable, desired: TableDefinition): Array<Step> {
	const names = new Set(desired.columns.map((column) => column.name));

	return [...stored.columns].flatMap(([name, column]) => {
		if (names.has(name)) return [];

		const reason = findRemovalBlocker(
			column,
			stored.indexes.has(toIndexName(desired.name, name, true)),
		);
		return reason === null ? [] : [block(desired.name, name, reason)];
	});
}

function diffTable(stored: StoredTable | null, desired: TableDefinition): Array<Step> {
	const columnSteps: Array<Step> = stored
		? [
				...desired.columns.flatMap((column) =>
					diffColumn(desired, column, stored.columns.get(column.name)),
				),
				...diffRemovals(stored, desired),
			]
		: [
				{
					kind: 'createTable',
					table: desired,
				},
			];
	const indexSteps = desired.indexes
		.filter((index) => !stored?.indexes.has(index.name))
		.map((index): Step => ({
			index,
			kind: 'createIndex',
			table: desired.name,
		}));

	return [...columnSteps, ...indexSteps];
}

function toColumnSql(column: ColumnDefinition): string {
	const sqlDefault = column.sqlDefault === null ? '' : ` DEFAULT ${column.sqlDefault}`;
	return `${quoteIdentifier(column.name)} ${declareColumn(column)}${sqlDefault}`;
}

function toSql(step: ApplicableStep): string {
	if (step.kind === 'createTable') {
		return `CREATE TABLE ${quoteIdentifier(step.table.name)} (${step.table.columns.map(toColumnSql).join(', ')})`;
	}
	if (step.kind === 'addColumn') {
		return `ALTER TABLE ${quoteIdentifier(step.table)} ADD COLUMN ${toColumnSql(step.column)}`;
	}

	const { column, name, unique } = step.index;
	return `CREATE ${unique ? 'UNIQUE ' : ''}INDEX ${quoteIdentifier(name)} ON ${quoteIdentifier(step.table)} (${quoteIdentifier(column)})`;
}

function planSteps(
	tables: ReadonlyArray<TableDefinition>,
	read: (table: string) => StoredTable | null,
): Result<Array<ApplicableStep>, DurableORMMigrationError> {
	const steps = tables.flatMap((table) => diffTable(read(table.name), table));
	const blocked = steps.flatMap((step) =>
		step.kind === 'blocked' ? [step.blocked] : [],
	);
	if (blocked.length > 0) {
		return Result.err(
			new DurableORMMigrationError({
				blocked,
			}),
		);
	}

	return Result.ok(steps.filter((step) => step.kind !== 'blocked'));
}

function applyTables(
	storage: DurableObjectStorage,
	tables: ReadonlyArray<TableDefinition>,
): Result<void, DurableORMMigrationError> {
	const fingerprint = JSON.stringify(tables);
	if (storage.kv.get(FINGERPRINT_KEY) === fingerprint) return Result.ok();

	const steps = planSteps(tables, (table) => readTable(storage.sql, table));
	if (steps.isErr()) return Result.err(steps.error);

	storage.transactionSync(() => {
		for (const step of steps.value) {
			storage.sql.exec(toSql(step));
		}
		storage.kv.put(FINGERPRINT_KEY, fingerprint);
	});

	return Result.ok();
}

/**
 * Creates the tables, columns, and indexes of `schema` that `storage` does not have yet.
 * Applies all of them or none, and never removes anything.
 */
export function migrate(
	storage: DurableObjectStorage,
	schema: Schema,
): Result<void, DurableORMMigrationError> {
	const tables = defineTables(schema);
	if (tables.isErr()) return Result.err(tables.error);

	return Result.try({
		catch: (cause) =>
			new DurableORMMigrationError({
				cause,
			}),
		try: () => applyTables(storage, tables.value),
	}).andThen((result) => result);
}

function toStoredTable(table: TableSnapshot | undefined): StoredTable | null {
	if (!table) return null;

	return {
		columns: new Map(Object.entries(table.columns)),
		indexes: new Set(Object.keys(table.indexes)),
	};
}

/**
 * The objects of a class are not all at the same version, so a fact about a column must
 * hold for every version so far. A column that the schema drops may be missing from then
 * on, because a new object creates the table without it.
 */
function mergeColumns(
	stored: StoredTable | null,
	table: TableDefinition,
): Array<[name: string, column: StoredColumn]> {
	const dropped = [...(stored?.columns ?? [])].map(
		([name, column]): [string, StoredColumn] => [
			name,
			{
				...column,
				mayBeMissing: true,
			},
		],
	);
	const current = table.columns.map((column): [string, StoredColumn] => {
		const previous = stored?.columns.get(column.name);
		const hasDefault = column.sqlDefault !== null;
		return [
			column.name,
			{
				alwaysHadDefault: hasDefault && previous?.alwaysHadDefault !== false,
				everHadDefault: hasDefault || previous?.everHadDefault === true,
				mayBeMissing: previous ? previous.mayBeMissing : stored !== null,
				notNull: column.notNull,
				primaryKey: column.primaryKey,
				sqlType: column.sqlType,
			},
		];
	});

	return [...dropped, ...current];
}

function mergeTable(
	previous: TableSnapshot | undefined,
	table: TableDefinition,
): TableSnapshot {
	return {
		columns: Object.fromEntries(mergeColumns(toStoredTable(previous), table)),
		indexes: {
			...previous?.indexes,
			...Object.fromEntries(
				table.indexes.map(({ column, name, unique }) => [
					name,
					`${column}${unique ? ' UNIQUE' : ''}`,
				]),
			),
		},
	};
}

/**
 * Checks, without an object, that the schema `to` has no change that is blocked for an
 * object of an earlier version. An object can skip versions, so the snapshot also records
 * which columns it may lack. Call it in a test, so that a blocked change fails before a
 * deploy.
 *
 * It does not see the rows of an object. A new `unique` on an existing column passes, but
 * its migration fails on an object that holds duplicates.
 *
 * ```ts
 * import snapshot from './schema.snapshot.json';
 *
 * it('migrates from the last schema', async ({ expect }) => {
 * 	const next = checkMigration({ from: snapshot, to: schema });
 * 	// Result<SchemaSnapshot, DurableORMMigrationError>
 *
 * 	expect(next.isOk()).toBe(true);
 * 	await expect(
 * 		`${JSON.stringify(next.unwrapOr(null), null, '\t')}\n`,
 * 	).toMatchFileSnapshot('./schema.snapshot.json');
 * });
 * ```
 *
 * @param options.from The snapshot that the last check returned, or `{}` for the first
 * @param options.to The schema to migrate to
 * @returns `Ok` with the snapshot to store for the next check, or
 *   `Err(DurableORMMigrationError)` with the columns that block the migration
 */
export function checkMigration({
	from,
	to,
}: {
	from: SchemaSnapshot;
	to: Schema;
}): Result<SchemaSnapshot, DurableORMMigrationError> {
	const tables = defineTables(to);
	if (tables.isErr()) return Result.err(tables.error);

	const stored = new Map(Object.entries(from));
	const steps = planSteps(tables.value, (table) => toStoredTable(stored.get(table)));
	if (steps.isErr()) return Result.err(steps.error);

	return Result.ok({
		...from,
		...Object.fromEntries(
			tables.value.map((table) => [
				table.name,
				mergeTable(stored.get(table.name), table),
			]),
		),
	});
}
