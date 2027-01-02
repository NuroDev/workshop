import type { StandardSchemaV1 } from '@standard-schema/spec';
import { Result, TaggedError } from 'better-result';

import { DurableORMMigrationError } from '#/durable-orm/errors.ts';
import type { BlockedColumn } from '#/durable-orm/errors.ts';
import { safeJsonParse } from '#/json.ts';
import type { JsonError } from '#/json.ts';

interface ColumnTypes {
	boolean: boolean;
	date: Date;
	json: unknown;
	number: number;
	string: string;
}

type ColumnType = keyof ColumnTypes;

/**
 * SQLite lets any number of rows hold `NULL` in a primary key, so one cannot be optional.
 */
type Presence =
	| {
			/**
			 * Lets the column hold `null`. A primary key cannot.
			 */
			optional?: boolean;
			primaryKey?: false;
	  }
	| {
			optional?: false;
			primaryKey?: boolean;
	  };

interface ColumnOptions<Type extends ColumnType> {
	/**
	 * Used when `create` leaves the column out. A function runs on each `create`. A
	 * literal also becomes the SQL default, which fills the existing rows of a new
	 * column, so the `schema` of a `json` column must accept it.
	 */
	default?: ColumnTypes[Type] | (() => ColumnTypes[Type]);
	index?: boolean;
	/**
	 * Validates each value read from a `json` column, and types it.
	 */
	schema?: Type extends 'json' ? StandardSchemaV1 : never;
	type: Type;
	unique?: boolean;
}

export type Column = {
	[Type in ColumnType]: ColumnOptions<Type> & Presence;
}[ColumnType];

export type Columns = Readonly<Record<string, Column>>;

/**
 * The tables of a Durable Object, by name, and the columns of each.
 */
export type Schema = Readonly<Record<string, Columns>>;

type InferValue<C extends Column> = C extends { schema: infer S extends StandardSchemaV1 }
	? StandardSchemaV1.InferOutput<S>
	: ColumnTypes[C['type']];

type Flatten<T> = {
	[K in keyof T]: T[K];
};

/**
 * A row of `Table` as it is read, such as `InferRow<typeof schema, 'users'>`.
 */
export type InferRow<S extends Schema, Table extends keyof S> = {
	-readonly [K in keyof S[Table]]:
		| InferValue<S[Table][K]>
		| (S[Table][K] extends { optional: true } ? null : never);
};

export type AnyRow = InferRow<Schema, string>;

type OptionalOnCreate<C extends Columns> = {
	[K in keyof C]: C[K] extends { default: unknown } | { optional: true } ? K : never;
}[keyof C];

/**
 * The values that create a row in `Table`. A column with a `default`, or that is
 * `optional`, can be left out.
 */
export type InferCreate<S extends Schema, Table extends keyof S> = Flatten<
	Omit<InferRow<S, Table>, OptionalOnCreate<S[Table]>> &
		Partial<Pick<InferRow<S, Table>, OptionalOnCreate<S[Table]>>>
>;

export type InferWhere<S extends Schema, Table extends keyof S> = {
	-readonly [K in keyof S[Table]]?: S[Table][K] extends { type: 'json' }
		? null
		: InferRow<S, Table>[K];
};

class UnstorableValueError extends TaggedError('UnstorableValueError')<{
	message: string;
	value: unknown;
}> {
	constructor(args: { type: ColumnType; value: unknown }) {
		super({
			message: `${String(args.value)} is not a value that a ${args.type} column can store`,
			value: args.value,
		});
	}
}

export type SqlValue = number | string | null;

interface Codec {
	decode: (stored: unknown, schema?: StandardSchemaV1) => Result<unknown, JsonError>;
	/**
	 * `JSON.stringify` returns `undefined` for a value that JSON cannot hold, whatever
	 * its type says.
	 */
	encode: (value: unknown) => number | string | undefined;
	/**
	 * Different for each type, so that SQLite itself records which one a column holds. It
	 * derives how it stores a value from the `INTEGER` or `TEXT` inside the name.
	 */
	sqlType: string;
}

const STORAGE_CODECS = {
	boolean: {
		decode: (stored) => Result.ok(Boolean(stored)),
		encode: Number,
		sqlType: 'BOOLEAN_INTEGER',
	},
	date: {
		decode: (stored) => Result.ok(new Date(Number(stored))),
		encode: Number,
		sqlType: 'DATE_INTEGER',
	},
	json: {
		decode: (stored, schema) =>
			schema
				? safeJsonParse(String(stored), schema)
				: safeJsonParse(String(stored)),
		encode: (value): string | undefined => JSON.stringify(value),
		sqlType: 'JSON_TEXT',
	},
	number: {
		decode: (stored) => Result.ok(stored),
		encode: Number,
		sqlType: 'REAL',
	},
	string: {
		decode: (stored) => Result.ok(stored),
		encode: (value): string | undefined => {
			const text = String(value);
			return text.isWellFormed() ? text : undefined;
		},
		sqlType: 'TEXT',
	},
} as const satisfies Record<ColumnType, Codec>;

/**
 * Converts `value` to the form that `column` stores.
 *
 * SQLite stores `undefined` and `NaN` as `NULL`, and half of a surrogate pair as U+FFFD,
 * without an error, so they are an `Err` here.
 */
export function encodeValue(column: Column, value: unknown): Result<SqlValue, unknown> {
	const storesNullAsJson = column.type === 'json' && !column.optional;
	if (value === null && !storesNullAsJson) return Result.ok(null);

	return Result.try({
		catch: (cause) => cause,
		try: () => STORAGE_CODECS[column.type].encode(value),
	}).andThen((encoded) => {
		if (value === undefined || encoded === undefined || Number.isNaN(encoded)) {
			return Result.err(
				new UnstorableValueError({
					type: column.type,
					value,
				}),
			);
		}

		return Result.ok(encoded);
	});
}

/**
 * Converts what `column` stores back to its value.
 */
export function decodeValue(column: Column, stored: unknown): Result<unknown, JsonError> {
	if (stored === null) return Result.ok(null);

	return STORAGE_CODECS[column.type].decode(stored, column.schema);
}

function isFactory(value: unknown): value is () => AnyRow[string] {
	return typeof value === 'function';
}

/**
 * Returns the value of a column that `create` leaves out, or `undefined` when `create`
 * needs one.
 */
export function resolveDefault(column: Column): AnyRow[string] {
	if (column.default === undefined) return column.optional ? null : undefined;

	return isFactory(column.default) ? column.default() : column.default;
}

/**
 * Quotes a table, column, or index name, so that any name is safe inside a statement.
 */
export function quoteIdentifier(name: string): string {
	return `"${name.replaceAll('"', '""')}"`;
}

/**
 * Maps the key of a column to its name in SQLite, such as `createdAt` to `created_at`.
 */
export function toColumnName(key: string): string {
	return key
		.replaceAll(/(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/gu, '_')
		.toLowerCase();
}

/**
 * A column as a table holds it. Once the column exists, a migration can only add its
 * indexes.
 */
export interface ColumnState {
	/**
	 * Whether an index that is not unique covers exactly this column.
	 */
	index: boolean;
	notNull: boolean;
	primaryKey: boolean;
	/**
	 * The SQL of the default, such as `'open'` with its quotes.
	 */
	sqlDefault: string | null;
	sqlType: string;
	/**
	 * Whether a unique index or a `UNIQUE` constraint covers exactly this column.
	 */
	unique: boolean;
}

export interface TableDefinition {
	/**
	 * The state of each column in a table that is created from the schema.
	 */
	columns: ReadonlyArray<readonly [name: string, state: ColumnState]>;
	name: string;
}

function toSqlLiteral(value: SqlValue): string | null {
	if (value === null) return null;
	if (typeof value === 'string') return `'${value.replaceAll("'", "''")}'`;

	// SQLite has no word for infinity, and reads a number that is too large as one.
	return String(value).replace('Infinity', '9e999');
}

function defineDefault(column: Column): Result<string | null, unknown> {
	if (column.default === undefined || isFactory(column.default)) return Result.ok(null);

	return encodeValue(column, column.default).andThen((stored) =>
		Result.try({
			catch: (cause) => cause,
			try: () => decodeValue(column, stored),
		})
			.andThen((decoded) => decoded)
			.map(() => toSqlLiteral(stored)),
	);
}

function isOptionalPrimaryKey({
	optional,
	primaryKey,
}: {
	optional?: boolean;
	primaryKey?: boolean;
}): boolean {
	return Boolean(optional && primaryKey);
}

function defineColumn(
	key: string,
	column: Column,
): Result<readonly [name: string, state: ColumnState], Omit<BlockedColumn, 'table'>> {
	const name = toColumnName(key);
	if (isOptionalPrimaryKey(column)) {
		return Result.err({
			column: name,
			reason: 'is both `optional` and the primary key, but SQLite would let many rows hold `null` in it. Remove one of the two',
		});
	}

	const unique = column.unique ?? false;
	return defineDefault(column)
		.map(
			(sqlDefault) =>
				[
					name,
					{
						index: !unique && (column.index ?? false),
						notNull: !column.optional,
						primaryKey: column.primaryKey ?? false,
						sqlDefault,
						sqlType: STORAGE_CODECS[column.type].sqlType,
						unique,
					},
				] as const,
		)
		.mapError((cause) => ({
			column: name,
			reason: `has a \`default\` that cannot be stored: ${String(cause)}`,
		}));
}

function defineTable(
	name: string,
	columns: Columns,
): Result<TableDefinition, DurableORMMigrationError> {
	const keys = Object.keys(columns);
	const names = keys.map(toColumnName);

	return Result.all(
		Object.entries(columns).map(([key, column], index) => {
			const first = names.indexOf(toColumnName(key));
			return first === index
				? defineColumn(key, column)
				: Result.err({
						column: toColumnName(key),
						reason: `is the column of both \`${keys[first]}\` and \`${key}\`. Rename one of the two keys`,
					});
		}),
	)
		.map((definitions) => ({
			columns: definitions,
			name,
		}))
		.mapError(
			(blocked) =>
				new DurableORMMigrationError({
					blocked: [
						{
							...blocked,
							table: name,
						},
					],
				}),
		);
}

/**
 * Turns a schema into the tables that SQLite must hold.
 */
export function defineTables(
	schema: Schema,
): Result<Array<TableDefinition>, DurableORMMigrationError> {
	return Result.all(
		Object.entries(schema).map(([name, columns]) => defineTable(name, columns)),
	);
}
