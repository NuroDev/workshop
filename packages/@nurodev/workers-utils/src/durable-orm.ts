import type { Result } from 'better-result';

import type {
	DurableORMMigrationError,
	DurableORMQueryError,
} from '#/durable-orm/errors.ts';
import { migrate } from '#/durable-orm/migrate.ts';
import type {
	AnyRow,
	InferCreate,
	InferRow,
	InferWhere,
	Schema,
} from '#/durable-orm/schema.ts';
import { TableStore } from '#/durable-orm/table.ts';
import type { DeleteOptions, QueryOptions, UpdateOptions } from '#/durable-orm/table.ts';

export { DurableORMMigrationError, DurableORMQueryError } from '#/durable-orm/errors.ts';
export { checkMigration } from '#/durable-orm/migrate.ts';
export type { SchemaSnapshot } from '#/durable-orm/migrate.ts';
export type { InferCreate, InferRow, Schema } from '#/durable-orm/schema.ts';

/**
 * Every error {@link DurableORM} can return. Use with `matchError` from `better-result`
 * for exhaustive handling.
 */
export type DurableORMError = DurableORMMigrationError | DurableORMQueryError;

/**
 * Returns `schema` as it is, with the exact type that the rows are inferred from. Call it
 * at module scope, so that other modules can import the schema and its row types.
 */
export function defineSchema<const S extends Schema>(schema: S): S {
	return schema;
}

type CreateOperations<S extends Schema> = {
	readonly [Table in keyof S]: (
		values: InferCreate<S, Table>,
	) => Result<InferRow<S, Table>, DurableORMError>;
};

type DeleteOperations<S extends Schema> = {
	readonly [Table in keyof S]: (
		options: DeleteOptions<InferWhere<S, Table>>,
	) => Result<Array<InferRow<S, Table>>, DurableORMError>;
};

type QueryOperations<S extends Schema> = {
	readonly [Table in keyof S]: (
		options?: QueryOptions<InferRow<S, Table>, InferWhere<S, Table>>,
	) => Result<Array<InferRow<S, Table>>, DurableORMError>;
};

type UpdateOperations<S extends Schema> = {
	readonly [Table in keyof S]: (
		options: UpdateOptions<InferRow<S, Table>, InferWhere<S, Table>>,
	) => Result<Array<InferRow<S, Table>>, DurableORMError>;
};

interface Operations<S extends Schema> {
	create: CreateOperations<S>;
	delete: DeleteOperations<S>;
	query: QueryOperations<S>;
	update: UpdateOperations<S>;
}

function mapTables<Operation>(
	tables: ReadonlyArray<readonly [name: string, table: TableStore]>,
	toOperation: (table: TableStore) => Operation,
): Record<string, Operation> {
	return Object.fromEntries(tables.map(([name, table]) => [name, toOperation(table)]));
}

/**
 * Typed SQL for a Durable Object, from a schema written in code.
 *
 * The constructor creates the tables, columns, and indexes that the storage does not have
 * yet. It never throws and never removes anything. `migration` holds the outcome. When
 * that is an `Err`, every operation returns the same error and touches nothing.
 *
 * ```ts
 * const schema = defineSchema({
 * 	users: {
 * 		email: {
 * 			type: 'string',
 * 			unique: true,
 * 		},
 * 		id: {
 * 			default: () => crypto.randomUUID(),
 * 			primaryKey: true,
 * 			type: 'string',
 * 		},
 * 		name: {
 * 			optional: true,
 * 			type: 'string',
 * 		},
 * 	},
 * });
 *
 * export class MyDurableObject extends DurableObject {
 * 	private readonly orm = new DurableORM({
 * 		schema,
 * 		storage: this.ctx.storage,
 * 	});
 *
 * 	public listUsers() {
 * 		const users = this.orm.query.users({
 * 			orderBy: [{ column: 'email', direction: 'asc' }],
 * 		});
 * 		// Result<Array<{ email: string; id: string; name: string | null }>, DurableORMError>
 * 		return users.unwrapOr(null);
 * 	}
 * }
 * ```
 *
 * An RPC method cannot return a `Result`, because RPC cannot serialize it. Return its
 * value instead.
 */
export class DurableORM<const S extends Schema> {
	/**
	 * Creates one row, and returns it with its defaults.
	 */
	readonly create: CreateOperations<S>;
	/**
	 * Deletes the rows that match `where`, and returns them.
	 */
	readonly delete: DeleteOperations<S>;
	/**
	 * Whether the constructor brought the storage to the schema.
	 */
	readonly migration: Result<void, DurableORMMigrationError>;
	/**
	 * Returns the rows that match `where`, or every row.
	 */
	readonly query: QueryOperations<S>;
	/**
	 * Updates the rows that match `where`, and returns them.
	 */
	readonly update: UpdateOperations<S>;

	constructor({ schema, storage }: { schema: S; storage: DurableObjectStorage }) {
		const migration = migrate(storage, schema);
		const tables = Object.entries(schema).map(
			([name, columns]) =>
				[
					name,
					new TableStore({
						columns,
						name,
						storage,
					}),
				] as const,
		);

		const operations = {
			create: mapTables(
				tables,
				(table) => (values: Partial<AnyRow>) =>
					migration.andThen(() => table.create(values)),
			),
			delete: mapTables(
				tables,
				(table) => (options: DeleteOptions) =>
					migration.andThen(() => table.delete(options)),
			),
			query: mapTables(
				tables,
				(table) => (options?: QueryOptions) =>
					migration.andThen(() => table.query(options)),
			),
			update: mapTables(
				tables,
				(table) => (options: UpdateOptions) =>
					migration.andThen(() => table.update(options)),
			),
		};
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The keys are the tables of `S` and each table decodes its own rows, but `Object.entries` widens both.
		const typed = operations as Operations<S>;

		this.create = typed.create;
		this.delete = typed.delete;
		this.migration = migration;
		this.query = typed.query;
		this.update = typed.update;
	}
}
