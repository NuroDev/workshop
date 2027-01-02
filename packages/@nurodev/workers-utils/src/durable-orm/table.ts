import { Result } from 'better-result';

import { DurableORMQueryError } from '#/durable-orm/errors.ts';
import {
	decodeValue,
	encodeValue,
	quoteIdentifier,
	resolveDefault,
	toColumnName,
} from '#/durable-orm/schema.ts';
import type { AnyRow, Column, Columns, SqlValue } from '#/durable-orm/schema.ts';

const NO_LIMIT = -1;

type Direction = 'asc' | 'desc';

interface OrderBy<Row> {
	column: Extract<keyof Row, string>;
	direction: Direction;
}

export interface QueryOptions<Row = AnyRow, Where = Partial<Row>> {
	/**
	 * The most rows to return. Defaults to all of them.
	 */
	limit?: number;
	/**
	 * Sorts by each entry in turn.
	 */
	orderBy?: ReadonlyArray<OrderBy<Row>>;
	/**
	 * The values that a row must equal, all of them. `null` matches an empty column.
	 */
	where?: Where;
}

export interface UpdateOptions<Row = AnyRow, Where = Partial<Row>> {
	/**
	 * The new values. A column that is left out or `undefined` keeps its value. With
	 * nothing to set, the rows that match are returned unchanged.
	 */
	set: Partial<Row>;
	/**
	 * The values that a row must equal, all of them. `{}` matches every row.
	 */
	where: Where;
}

export interface DeleteOptions<Where = Partial<AnyRow>> {
	/**
	 * The values that a row must equal, all of them. `{}` matches every row.
	 */
	where: Where;
}

interface TableColumn {
	config: Column;
	name: string;
}

interface EncodedValues {
	bindings: ReadonlyArray<SqlValue>;
	columns: ReadonlyArray<string>;
}

interface Filter {
	bindings: ReadonlyArray<SqlValue>;
	clause: string;
}

/**
 * Reads and writes the rows of one table. An operation that returns an `Err` changes
 * nothing.
 */
export class TableStore {
	private readonly _columns: ReadonlyMap<string, TableColumn>;
	private readonly _identifier: string;
	private readonly _name: string;
	private readonly _storage: DurableObjectStorage;

	constructor(options: {
		columns: Columns;
		name: string;
		storage: DurableObjectStorage;
	}) {
		this._columns = new Map(
			Object.entries(options.columns).map(([key, config]) => [
				key,
				{
					config,
					name: toColumnName(key),
				},
			]),
		);
		this._identifier = quoteIdentifier(options.name);
		this._name = options.name;
		this._storage = options.storage;
	}

	create(values: Partial<AnyRow>): Result<AnyRow | undefined, DurableORMQueryError> {
		const row = Result.try({
			catch: (cause) => this._fail(cause),
			try: () => {
				const given = new Map(
					Object.entries(values).filter(([, value]) => value !== undefined),
				);
				const defaults = [...this._columns].flatMap(
					([key, { config }]): Array<[string, AnyRow[string]]> =>
						given.has(key) ? [] : [[key, resolveDefault(config)]],
				);
				return [...given, ...defaults];
			},
		});

		return row
			.andThen((entries) => this._encode(entries))
			.andThen(({ bindings, columns }) =>
				this._runInTransaction(
					// oxlint-disable-next-line nurodev/no-interpolated-sql -- Only quoted identifiers from the schema are interpolated, and every value is bound.
					`INSERT INTO ${this._identifier} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')}) RETURNING *`,
					bindings,
				),
			)
			.map(([created]) => created);
	}

	delete({ where }: DeleteOptions): Result<Array<AnyRow>, DurableORMQueryError> {
		return this._filter(where).andThen(({ bindings, clause }) =>
			this._runInTransaction(
				// oxlint-disable-next-line nurodev/no-interpolated-sql -- Only quoted identifiers from the schema are interpolated, and every value is bound.
				`DELETE FROM ${this._identifier}${clause} RETURNING *`,
				bindings,
			),
		);
	}

	query({ limit = NO_LIMIT, orderBy = [], where = {} }: QueryOptions = {}): Result<
		Array<AnyRow>,
		DurableORMQueryError
	> {
		return Result.all([this._filter(where), this._order(orderBy)]).andThen(
			([{ bindings, clause }, order]) =>
				this._runInTransaction(
					// oxlint-disable-next-line nurodev/no-interpolated-sql -- Only quoted identifiers from the schema are interpolated, and every value is bound.
					`SELECT * FROM ${this._identifier}${clause}${order} LIMIT ?`,
					[...bindings, limit],
				),
		);
	}

	update({ set, where }: UpdateOptions): Result<Array<AnyRow>, DurableORMQueryError> {
		const changes = Object.entries(set).filter(([, value]) => value !== undefined);
		if (changes.length === 0) {
			return this.query({
				where,
			});
		}

		return Result.all([this._encode(changes), this._filter(where)]).andThen(
			([{ bindings, columns }, filter]) =>
				this._runInTransaction(
					// oxlint-disable-next-line nurodev/no-interpolated-sql -- Only quoted identifiers from the schema are interpolated, and every value is bound.
					`UPDATE ${this._identifier} SET ${columns.map((column) => `${column} = ?`).join(', ')}${filter.clause} RETURNING *`,
					[...bindings, ...filter.bindings],
				),
		);
	}

	private _decode(
		stored: Record<string, SqlStorageValue>,
	): Result<AnyRow, DurableORMQueryError> {
		const entries = [...this._columns].map(([key, { config, name }]) =>
			decodeValue(config, stored[name])
				.map((value) => [key, value] as const)
				.mapError((cause) => this._fail(cause, key)),
		);

		return Result.all(entries).map((row) => Object.fromEntries(row));
	}

	private _encode(
		values: ReadonlyArray<[key: string, value: AnyRow[string]]>,
	): Result<EncodedValues, DurableORMQueryError> {
		const entries = values.map(([key, value]) => this._encodeValue(key, value));

		return Result.all(entries).map((bindings) => ({
			bindings,
			columns: values.map(([key]) => quoteIdentifier(toColumnName(key))),
		}));
	}

	private _encodeValue(
		key: string,
		value: AnyRow[string],
	): Result<SqlValue, DurableORMQueryError> {
		return this._find(key).andThen(({ config }) =>
			encodeValue(config, value).mapError((cause) => this._fail(cause, key)),
		);
	}

	private _runInTransaction(
		statement: string,
		bindings: ReadonlyArray<SqlValue>,
	): Result<Array<AnyRow>, DurableORMQueryError> {
		return Result.try({
			catch: (cause) =>
				DurableORMQueryError.is(cause) ? cause : this._fail(cause),
			try: () =>
				this._storage.transactionSync(() => {
					const rows = this._readRows(statement, bindings);
					// oxlint-disable-next-line nurodev/result/no-throw -- `transactionSync` rolls back only when its callback throws, and `Result.try` turns the error back into an `Err`.
					if (rows.isErr()) throw rows.error;

					return rows.value;
				}),
		});
	}

	private _fail(cause: unknown, column?: string): DurableORMQueryError {
		return new DurableORMQueryError({
			cause,
			column,
			table: this._name,
		});
	}

	/**
	 * `IS` equals `=`, except that it also matches `NULL`.
	 */
	private _filter(where: Partial<AnyRow>): Result<Filter, DurableORMQueryError> {
		const entries = Object.entries(where);
		const json = entries.find(
			([key, value]) =>
				value !== null && this._columns.get(key)?.config.type === 'json',
		);
		if (json) {
			return Result.err(
				this._fail(
					new Error(
						'`where` can compare a `json` column only with `null`, because equal JSON values can be stored as different text',
					),
					json[0],
				),
			);
		}

		return this._encode(entries).map(({ bindings, columns }) => ({
			bindings,
			clause:
				columns.length === 0
					? ''
					: ` WHERE ${columns.map((column) => `${column} IS ?`).join(' AND ')}`,
		}));
	}

	/**
	 * TypeScript accepts a variable with keys that the schema does not have. To ignore
	 * such a key would match too many rows in `where`, and lose a value in `create`.
	 */
	private _find(key: string): Result<TableColumn, DurableORMQueryError> {
		const column = this._columns.get(key);
		return column
			? Result.ok(column)
			: Result.err(this._fail(new Error('The schema has no such column'), key));
	}

	private _order(
		orderBy: ReadonlyArray<OrderBy<AnyRow>>,
	): Result<string, DurableORMQueryError> {
		const terms = orderBy.map(({ column, direction }) =>
			this._find(column).map(
				({ name }) =>
					`${quoteIdentifier(name)} ${direction === 'desc' ? 'DESC' : 'ASC'}`,
			),
		);

		return Result.all(terms).map((columns) =>
			columns.length === 0 ? '' : ` ORDER BY ${columns.join(', ')}`,
		);
	}

	private _readRows(
		statement: string,
		bindings: ReadonlyArray<SqlValue>,
	): Result<Array<AnyRow>, DurableORMQueryError> {
		const rows = this._storage.sql
			.exec<Record<string, SqlStorageValue>>(statement, ...bindings)
			.toArray();

		return Result.all(rows.map((row) => this._decode(row)));
	}
}
