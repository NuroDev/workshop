import type { Result } from 'better-result';
import { matchError } from 'better-result';
import { describe, expectTypeOf, it } from 'vite-plus/test';

import { DurableORMMigrationError, DurableORMQueryError } from '#/durable-orm.ts';
import type {
	DurableORMError,
	InferCreate,
	InferRow,
	Schema,
	DurableORM,
} from '#/durable-orm.ts';
import type { PROFILES, USERS, VALUES } from '#/tests/durable-orm/helpers.ts';

describe('types', () => {
	interface User {
		createdAt: Date;
		email: string;
		id: string;
		name: string | null;
	}

	it('infers the row and the create values from the schema', () => {
		expectTypeOf<InferRow<typeof USERS, 'users'>>().toEqualTypeOf<User>();
		expectTypeOf<InferCreate<typeof USERS, 'users'>>().toEqualTypeOf<{
			createdAt?: Date;
			email: string;
			id?: string;
			name?: string | null;
		}>();
		expectTypeOf<InferRow<typeof PROFILES, 'profiles'>>().toEqualTypeOf<{
			id: number;
			settings: { theme: string };
		}>();
		expectTypeOf<InferRow<typeof VALUES, 'values'>['data']>().toBeUnknown();
	});

	it('types each operation by its table', () => {
		type Orm = DurableORM<typeof USERS>;
		type Rows = Result<Array<User>, DurableORMError>;

		expectTypeOf<ReturnType<Orm['delete']['users']>>().toEqualTypeOf<Rows>();
		expectTypeOf<ReturnType<Orm['create']['users']>>().toEqualTypeOf<
			Result<User, DurableORMError>
		>();
		expectTypeOf<ReturnType<Orm['query']['users']>>().toEqualTypeOf<Rows>();
		expectTypeOf<ReturnType<Orm['update']['users']>>().toEqualTypeOf<Rows>();
	});

	it('requires `where` on a delete and an update', () => {
		type Orm = DurableORM<typeof USERS>;

		expectTypeOf<{ where?: { id: string } }>().not.toExtend<
			Parameters<Orm['delete']['users']>[0]
		>();
		expectTypeOf<{ set: { name: string } }>().not.toExtend<
			Parameters<Orm['update']['users']>[0]
		>();
	});

	it('compares a `json` column only with `null` in `where`', () => {
		type Where = NonNullable<
			Parameters<DurableORM<typeof VALUES>['delete']['values']>[0]
		>['where'];

		expectTypeOf<Where['data']>().toEqualTypeOf<null | undefined>();
		expectTypeOf<Where['label']>().toEqualTypeOf<string | null | undefined>();
		expectTypeOf<{ data: { a: 1 } }>().not.toExtend<Where>();
	});

	it('accepts only a `default` that matches the `type`', () => {
		type Column = Schema[string][string];

		expectTypeOf<{ default: () => Date; type: 'date' }>().toExtend<Column>();
		expectTypeOf<{ default: () => string; type: 'date' }>().not.toExtend<Column>();
		expectTypeOf<{ default: 'a'; type: 'string' }>().toExtend<Column>();
		expectTypeOf<{ default: 1; type: 'string' }>().not.toExtend<Column>();
	});

	it('rejects `optional` on a primary key', () => {
		type Column = Schema[string][string];

		expectTypeOf<{ primaryKey: true; type: 'string' }>().toExtend<Column>();
		expectTypeOf<{
			optional: false;
			primaryKey: true;
			type: 'string';
		}>().toExtend<Column>();
		expectTypeOf<{
			optional: true;
			primaryKey: false;
			type: 'string';
		}>().toExtend<Column>();
		expectTypeOf<{
			optional: true;
			primaryKey: true;
			type: 'string';
		}>().not.toExtend<Column>();
	});

	it('match exhaustively over `DurableORMError`', ({ expect }) => {
		const errors: Array<DurableORMError> = [
			new DurableORMMigrationError({
				cause: 'x',
			}),
			new DurableORMQueryError({
				cause: 'x',
				table: 'users',
			}),
		];

		const tags = errors.map((error) =>
			matchError(error, {
				DurableORMMigrationError: () => 'migration',
				DurableORMQueryError: () => 'query',
			}),
		);

		expect(tags).toEqual(['migration', 'query']);
	});
});
