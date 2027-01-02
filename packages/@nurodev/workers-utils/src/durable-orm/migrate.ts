import { Result } from 'better-result';

import { DurableORMMigrationError } from '#/durable-orm/errors.ts';
import type { BlockedColumn } from '#/durable-orm/errors.ts';
import { defineTables, quoteIdentifier } from '#/durable-orm/schema.ts';
import type { ColumnState, Schema, TableDefinition } from '#/durable-orm/schema.ts';

/**
 * The different states of one column. `null` is a table that does not have the column.
 */
type ColumnStates = ReadonlyArray<ColumnState | null>;

type TableStates = Readonly<Record<string, ColumnStates>>;

/**
 * Every state that an object of a class can hold each column in, by table and column.
 * Keep it in a file beside your tests, and let {@link checkMigration} update it.
 */
export type SchemaSnapshot = Readonly<Record<string, TableStates>>;

interface ColumnChange {
	column: string;
	/**
	 * The state in a table that is created from the schema, or `null` when the schema
	 * does not name the column.
	 */
	created: ColumnState | null;
	stored: ColumnStates;
	table: string;
}

interface NewIndex {
	column: string;
	name: string;
	statement: string;
	table: string;
}

interface MigratedColumn {
	indexes: ReadonlyArray<NewIndex>;
	state: ColumnState | null;
	statements: ReadonlyArray<string>;
}

interface ColumnPlan extends ColumnChange {
	/**
	 * The outcome for each stored state.
	 */
	migrated: ReadonlyArray<MigratedColumn>;
}

function declareColumn({ notNull, primaryKey, sqlType }: ColumnState): string {
	return `${sqlType}${primaryKey ? ' PRIMARY KEY' : ''}${notNull ? ' NOT NULL' : ''}`;
}

function toColumnSql(name: string, state: ColumnState): string {
	const sqlDefault = state.sqlDefault === null ? '' : ` DEFAULT ${state.sqlDefault}`;
	return `${quoteIdentifier(name)} ${declareColumn(state)}${sqlDefault}`;
}

/**
 * The double underscores keep `user.session_id` and `user_session.id` apart, because one
 * object cannot hold two indexes of the same name.
 */
function toIndexName(table: string, column: string, kind: 'index' | 'unique'): string {
	return `${table}__${column}__${kind === 'index' ? 'idx' : 'unique'}`;
}

function findNewIndexes(
	{ column, table }: Pick<ColumnChange, 'column' | 'table'>,
	from: ColumnState | null,
	to: ColumnState,
): Array<NewIndex> {
	return (['index', 'unique'] as const).flatMap((kind) => {
		if (!to[kind] || from?.[kind]) return [];

		const name = toIndexName(table, column, kind);
		return [
			{
				column,
				name,
				statement: `CREATE ${kind === 'unique' ? 'UNIQUE ' : ''}INDEX ${quoteIdentifier(name)} ON ${quoteIdentifier(table)} (${quoteIdentifier(column)})`,
				table,
			},
		];
	});
}

function toTableSql({ columns, name }: TableDefinition): string {
	return `CREATE TABLE ${quoteIdentifier(name)} (${columns.map(([column, state]) => toColumnSql(column, state)).join(', ')})`;
}

function addColumn(
	change: ColumnChange,
	created: ColumnState,
): Result<MigratedColumn, string> {
	const subject = `cannot be added to an object whose table does not have it yet, because`;
	if (created.primaryKey) {
		return Result.err(
			`${subject} SQLite cannot add a primary key. Undo the change, or rebuild the table with your own SQL`,
		);
	}

	const isRequired = created.sqlDefault === null && created.notNull;
	const isRepeated = created.sqlDefault !== null && created.unique;
	if (isRequired || isRepeated) {
		const problem = isRequired
			? `it is required and has no literal \`default\` to fill the existing rows with`
			: `it is \`unique\` and its literal \`default\` would give every existing row the same value`;
		const canBecomeOptional = change.stored.every((state) => !state?.notNull);
		return Result.err(
			`${subject} ${problem}. Give it a literal \`default\` and no \`unique\`${canBecomeOptional ? `, or make it \`optional\` with no literal \`default\`` : ''}`,
		);
	}

	return Result.ok({
		indexes: findNewIndexes(change, null, created),
		state: created,
		statements: [
			`ALTER TABLE ${quoteIdentifier(change.table)} ADD COLUMN ${toColumnSql(change.column, created)}`,
		],
	});
}

function keepColumn(
	change: ColumnChange,
	created: ColumnState,
	state: ColumnState,
): Result<MigratedColumn, string> {
	const from = declareColumn(state);
	const to = declareColumn(created);
	if (from !== to) {
		return Result.err(
			`is stored as ${from}, but the schema declares ${to}. Undo the change, or rebuild the table with your own SQL`,
		);
	}

	const indexed = {
		...state,
		index: state.index || created.index,
		unique: state.unique || created.unique,
	};
	return Result.ok({
		indexes: findNewIndexes(change, state, indexed),
		state: indexed,
		statements: [],
	});
}

/**
 * `create` names only the columns of the schema, so SQLite gives a leftover one the same
 * value in every new row: its default, or `NULL`.
 */
function leaveColumn(state: ColumnState | null): Result<MigratedColumn, string> {
	if (state?.sqlDefault === null && state.notNull) {
		return Result.err(
			`is not in the schema, but it is stored as required and without a SQL default, so every \`create\` would fail. Restore the column, or drop it with your own SQL before you construct \`DurableORM\``,
		);
	}
	if (state && state.sqlDefault !== null && (state.primaryKey || state.unique)) {
		const [constraint, remedy] = state.primaryKey
			? ['as the primary key', 'rebuild the table']
			: ['with a unique index', 'drop its index'];
		return Result.err(
			`is not in the schema, but it is stored ${constraint} and with a SQL default, so the second \`create\` would fail. Restore the column, or ${remedy} with your own SQL before you construct \`DurableORM\``,
		);
	}

	return Result.ok({
		indexes: [],
		state,
		statements: [],
	});
}

/**
 * Brings a column from one stored state to the schema. An `Err` holds the reason why it
 * cannot.
 */
function migrateColumn(
	change: ColumnChange,
	state: ColumnState | null,
): Result<MigratedColumn, string> {
	if (!change.created) return leaveColumn(state);
	if (!state) return addColumn(change, change.created);

	return keepColumn(change, change.created, state);
}

function planColumn(change: ColumnChange): Result<ColumnPlan, Array<BlockedColumn>> {
	const [migrated, reasons] = Result.partition(
		change.stored.map((state) => migrateColumn(change, state)),
	);
	if (reasons.length === 0) {
		return Result.ok({
			...change,
			migrated,
		});
	}

	return Result.err(
		[...new Set(reasons)].map((reason) => ({
			column: change.column,
			reason,
			table: change.table,
		})),
	);
}

function findChanges(
	{ columns, name: table }: TableDefinition,
	from: TableStates | undefined,
): Array<ColumnChange> {
	const created = new Map(columns);
	const stored = new Map(Object.entries(from ?? {}));
	const withoutColumn = from ? [null] : [];

	return [...new Set([...stored.keys(), ...created.keys()])].map((column) => ({
		column,
		created: created.get(column) ?? null,
		stored: stored.get(column) ?? withoutColumn,
		table,
	}));
}

/**
 * Plans each column in every state that `from` gives it. An object is a snapshot too,
 * with one state for each column.
 */
function planColumns(
	from: SchemaSnapshot,
	tables: ReadonlyArray<TableDefinition>,
): Result<Array<ColumnPlan>, DurableORMMigrationError> {
	const stored = new Map(Object.entries(from));
	const [plans, blocked] = Result.partition(
		tables.flatMap((table) =>
			findChanges(table, stored.get(table.name)).map(planColumn),
		),
	);

	return blocked.length === 0
		? Result.ok(plans)
		: Result.err(
				new DurableORMMigrationError({
					blocked: blocked.flat(),
				}),
			);
}

function readTable(sql: SqlStorage, table: string): TableStates | null {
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

	// `RENAME COLUMN` keeps the name of an index, so only what the index covers tells which column it is for.
	const indexes = sql
		.exec<{ column: string | null; unique: number }>(
			`SELECT info.name AS "column", list."unique" FROM pragma_index_list(?) AS list JOIN pragma_index_info(list.name) AS info WHERE list.origin <> 'pk' AND list.partial = 0 GROUP BY list.name HAVING COUNT(*) = 1`,
			table,
		)
		.toArray();
	const indexed = new Set(
		indexes.filter(({ unique }) => unique === 0).map(({ column }) => column),
	);
	const unique = new Set(
		indexes.filter((index) => index.unique === 1).map(({ column }) => column),
	);

	return Object.fromEntries(
		columns.map(({ dflt_value, name, notnull, pk, type }) => [
			name,
			[
				{
					index: indexed.has(name),
					notNull: notnull === 1,
					primaryKey: pk > 0,
					sqlDefault: dflt_value,
					sqlType: type,
					unique: unique.has(name),
				},
			],
		]),
	);
}

function findTakenNames(
	sql: SqlStorage,
	indexes: ReadonlyArray<NewIndex>,
): Array<BlockedColumn> {
	return indexes.flatMap(({ column, name, table }) =>
		sql
			.exec<{ owner: string }>(
				"SELECT tbl_name AS owner FROM sqlite_master WHERE type = 'index' AND name = ? COLLATE NOCASE",
				name,
			)
			.toArray()
			.map(({ owner }) => ({
				column,
				reason: `needs the index \`${name}\`, but a different index on the table \`${owner}\` has that name. Run \`DROP INDEX ${quoteIdentifier(name)}\` before you construct \`DurableORM\`, which then creates every index that the schema declares`,
				table,
			})),
	);
}

function applyTables(
	storage: DurableObjectStorage,
	tables: ReadonlyArray<TableDefinition>,
): Result<void, DurableORMMigrationError> {
	const stored = new Map(
		tables.flatMap(({ name }) => {
			const columns = readTable(storage.sql, name);
			return columns ? [[name, columns] as const] : [];
		}),
	);

	const plans = planColumns(Object.fromEntries(stored), tables);
	if (plans.isErr()) return Result.err(plans.error);

	const newTables = tables.filter(({ name }) => !stored.has(name));
	const migrated = plans.value.flatMap((plan) => plan.migrated);
	const indexes = [
		...newTables.flatMap(({ columns, name: table }) =>
			columns.flatMap(([column, state]) =>
				findNewIndexes(
					{
						column,
						table,
					},
					null,
					state,
				),
			),
		),
		...migrated.flatMap((column) => column.indexes),
	];
	const blocked = findTakenNames(storage.sql, indexes);
	if (blocked.length > 0) {
		return Result.err(
			new DurableORMMigrationError({
				blocked,
			}),
		);
	}

	const statements = [
		...newTables.map(toTableSql),
		...migrated.flatMap((column) => column.statements),
		...indexes.map(({ statement }) => statement),
	];
	storage.transactionSync(() => {
		for (const statement of statements) {
			storage.sql.exec(statement);
		}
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

/**
 * Keeps the stored states too, for the objects that have not started since.
 */
function collectStates({ created, migrated, stored }: ColumnPlan): ColumnStates {
	const states = [...stored, ...migrated.map(({ state }) => state), created];
	const byContent = new Map(
		states.map((state) => [
			JSON.stringify(
				state && [
					declareColumn(state),
					state.sqlDefault,
					state.index,
					state.unique,
				],
			),
			state,
		]),
	);

	return [...byContent.values()];
}

function collectTable(plans: ReadonlyArray<ColumnPlan>): TableStates {
	return Object.fromEntries(plans.map((plan) => [plan.column, collectStates(plan)]));
}

/**
 * Checks, without an object, that no object of an earlier version is blocked by the
 * schema `to`. Call it in a test, so that a blocked change fails before a deploy.
 *
 * An object can skip versions, so the snapshot holds the states of every version, not
 * only of the last.
 *
 * It does not see the rows of an object, or the names of its indexes. A new `unique` on
 * an existing column passes, but its migration fails on an object that holds duplicates.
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
	const plans = defineTables(to).andThen((tables) => planColumns(from, tables));
	if (plans.isErr()) return Result.err(plans.error);

	const tables = Map.groupBy(plans.value, ({ table }) => table);
	return Result.ok({
		...from,
		...Object.fromEntries(
			[...tables].map(([table, columns]) => [table, collectTable(columns)]),
		),
	});
}
