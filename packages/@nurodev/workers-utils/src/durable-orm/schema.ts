import type { StandardSchemaV1 } from '@standard-schema/spec';
import { Result, TaggedError } from 'better-result';

import { DurableORMMigrationError } from '#/durable-orm/errors.ts';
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

interface ColumnOptions<Type extends ColumnType> {
	/**
	 * Used when `create` leaves the column out. A function runs on each `create`. A
	 * literal also becomes the SQL default, which fills the existing rows of a new
	 * column.
	 */
	default?: ColumnTypes[Type] | (() => ColumnTypes[Type]);
	index?: boolean;
	/**
	 * Lets the column hold `null`.
	 */
	optional?: boolean;
	primaryKey?: boolean;
	/**
	 * Validates each value read from a `json` column, and types it.
	 */
	schema?: Type extends 'json' ? StandardSchemaV1 : never;
	type: Type;
	unique?: boolean;
}

export type Column = {
	[Type in ColumnType]: ColumnOptions<Type>;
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

/**
 * The values that select rows of `Table`. Equal JSON values can differ as text, so a
 * `json` column can only be compared with `null`.
 */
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

type SqlType = 'INTEGER' | 'REAL' | 'TEXT';

interface Codec {
	decode: (stored: unknown, schema?: StandardSchemaV1) => Result<unknown, JsonError>;
	/**
	 * `JSON.stringify` returns `undefined` for a value that JSON cannot hold, whatever
	 * its type says.
	 */
	encode: (value: unknown) => number | string | undefined;
	sqlType: SqlType;
}

const STORAGE_CODECS = {
	boolean: {
		decode: (stored) => Result.ok(Boolean(stored)),
		encode: Number,
		sqlType: 'INTEGER',
	},
	date: {
		decode: (stored) => Result.ok(new Date(Number(stored))),
		encode: Number,
		sqlType: 'INTEGER',
	},
	json: {
		decode: (stored, schema) =>
			schema
				? safeJsonParse(String(stored), schema)
				: safeJsonParse(String(stored)),
		encode: (value): string | undefined => JSON.stringify(value),
		sqlType: 'TEXT',
	},
	number: {
		decode: (stored) => Result.ok(stored),
		encode: Number,
		sqlType: 'REAL',
	},
	string: {
		decode: (stored) => Result.ok(stored),
		encode: String,
		sqlType: 'TEXT',
	},
} as const satisfies Record<ColumnType, Codec>;

/**
 * Converts `value` to the form that `column` stores.
 *
 * SQLite stores `undefined` and `NaN` as `NULL` without an error, so they are an `Err`
 * here. `null` is a JSON value, so a required `json` column stores it as JSON.
 */
export function encodeValue(column: Column, value: unknown): Result<SqlValue, unknown> {
	if (value === null && (column.type !== 'json' || column.optional)) {
		return Result.ok(null);
	}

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

export interface ColumnDefinition {
	name: string;
	notNull: boolean;
	primaryKey: boolean;
	sqlDefault: string | null;
	sqlType: SqlType;
}

export interface IndexDefinition {
	column: string;
	name: string;
	unique: boolean;
}

export interface TableDefinition {
	columns: ReadonlyArray<ColumnDefinition>;
	indexes: ReadonlyArray<IndexDefinition>;
	name: string;
}

function toSqlLiteral(value: SqlValue): string | null {
	if (value === null) return null;
	if (typeof value === 'string') return `'${value.replaceAll("'", "''")}'`;

	// SQLite has no word for infinity, and reads a number that is too large as one.
	return String(value).replace('Infinity', '9e999');
}

function defineColumn(
	key: string,
	column: Column,
): Result<ColumnDefinition, { column: string; reason: string }> {
	const name = toColumnName(key);
	const sqlDefault =
		column.default === undefined || isFactory(column.default)
			? Result.ok(null)
			: encodeValue(column, column.default);

	return sqlDefault
		.map((value) => ({
			name,
			notNull: !column.optional,
			primaryKey: column.primaryKey ?? false,
			sqlDefault: toSqlLiteral(value),
			sqlType: STORAGE_CODECS[column.type].sqlType,
		}))
		.mapError((cause) => ({
			column: name,
			reason: `has a \`default\` that cannot be stored: ${String(cause)}`,
		}));
}

/**
 * The double underscores keep `user.session_id` and `user_session.id` apart, because one
 * object cannot hold two indexes of the same name.
 */
/**
 * Returns the name of the index on `column`. The name says whether the index is unique,
 * because the name is all that the migration reads back from the storage.
 */
export function toIndexName(table: string, column: string, unique: boolean): string {
	return `${table}__${column}__${unique ? 'unique' : 'idx'}`;
}

function defineIndexes(table: string, columns: Columns): Array<IndexDefinition> {
	return Object.entries(columns)
		.filter(([, column]) => column.index === true || column.unique === true)
		.map(([key, column]) => {
			const name = toColumnName(key);
			const unique = column.unique ?? false;
			return {
				column: name,
				name: toIndexName(table, name, unique),
				unique,
			};
		});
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
			indexes: defineIndexes(name, columns),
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
