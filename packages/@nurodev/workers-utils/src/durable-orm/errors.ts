import { TaggedError } from 'better-result';

/**
 * A column that a migration cannot bring to the schema on its own.
 */
export interface BlockedColumn {
	/**
	 * The name of the column in SQLite, such as `created_at` for the key `createdAt`.
	 */
	column: string;
	reason: string;
	table: string;
}

/**
 * The stored tables could not be brought to the schema, so none of them changed.
 *
 * `blocked` lists the columns that need a change from you. It is empty when a statement
 * failed instead, and `cause` then holds what it threw.
 */
export class DurableORMMigrationError extends TaggedError('DurableORMMigrationError')<{
	blocked: ReadonlyArray<BlockedColumn>;
	cause?: unknown;
	message: string;
}> {
	constructor(args: { blocked: ReadonlyArray<BlockedColumn> } | { cause: unknown }) {
		if ('blocked' in args) {
			const reasons = args.blocked.map(
				({ column, reason, table }) => `\`${table}.${column}\` ${reason}`,
			);
			super({
				blocked: args.blocked,
				message: `Failed to migrate to the schema: ${reasons.join('; ')}`,
			});
			return;
		}

		super({
			blocked: [],
			cause: args.cause,
			message: `Failed to migrate to the schema: ${String(args.cause)}`,
		});
	}
}

/**
 * A statement failed, or a value could not be converted to or from its stored form. The
 * operation changed nothing.
 */
export class DurableORMQueryError extends TaggedError('DurableORMQueryError')<{
	cause: unknown;
	message: string;
	table: string;
}> {
	constructor(args: { cause: unknown; column?: string; table: string }) {
		const subject =
			args.column === undefined ? args.table : `${args.table}.${args.column}`;
		super({
			cause: args.cause,
			message: `Failed to query \`${subject}\`: ${String(args.cause)}`,
			table: args.table,
		});
	}
}
