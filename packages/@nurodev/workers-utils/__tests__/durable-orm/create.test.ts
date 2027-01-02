import { describe, it } from 'vite-plus/test';

import { DurableORM, DurableORMQueryError } from '#/durable-orm.ts';
import {
	CREATED_AT,
	ITEMS,
	USERS,
	createItems,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';

describe('create', () => {
	it('returns the stored row with its defaults', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: USERS,
				storage,
			});

			const created = orm.create.users({
				email: 'ada@example.com',
			});

			expect(orm.migration.isOk()).toBe(true);
			expect(created.unwrapOr(null)).toEqual({
				createdAt: CREATED_AT,
				email: 'ada@example.com',
				id: expect.stringMatching(/^[0-9a-f-]{36}$/u),
				name: null,
			});
			expect(orm.query.users().unwrapOr(null)).toEqual([created.unwrapOr(null)]);
		});
	});

	it('prefers a given value over the default', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: USERS,
				storage,
			});

			const created = orm.create.users({
				createdAt: new Date(0),
				email: 'ada@example.com',
				id: 'ada',
				name: 'Ada',
			});

			expect(created.unwrapOr(null)).toEqual({
				createdAt: new Date(0),
				email: 'ada@example.com',
				id: 'ada',
				name: 'Ada',
			});
		});
	});

	it('uses the literal default of the current schema, not of the stored table', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			createItems(storage);
			const older = new DurableORM({
				schema: {
					items: {
						...ITEMS.items,
						status: {
							default: 'open',
							type: 'string',
						},
					},
				},
				storage,
			});
			expect(older.migration.isOk()).toBe(true);

			const orm = new DurableORM({
				schema: {
					items: {
						...ITEMS.items,
						status: {
							default: 'new',
							type: 'string',
						},
					},
				},
				storage,
			});
			const created = orm.create.items({
				id: 2,
				title: 'second',
			});

			expect(created.unwrapOr(null)).toMatchObject({
				status: 'new',
			});
		});
	});

	it('returns `DurableORMQueryError` when a unique value is taken', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: USERS,
				storage,
			});
			orm.create.users({
				email: 'ada@example.com',
			});

			const error = getError(
				orm.create.users({
					email: 'ada@example.com',
				}),
			);

			expect(DurableORMQueryError.is(error)).toBe(true);
			if (!DurableORMQueryError.is(error)) return;

			expect(error.table).toBe('users');
			expect(error.cause).toBeInstanceOf(Error);
			expect(error.message).toContain('UNIQUE constraint failed: users.email');
		});
	});

	it('returns `DurableORMQueryError` when a default throws', async ({ expect }) => {
		await withStorage((storage) => {
			const cause = new Error('No more IDs');
			const orm = new DurableORM({
				schema: {
					users: {
						id: {
							default: (): string => {
								throw cause;
							},
							type: 'string',
						},
					},
				},
				storage,
			});

			const error = getError(orm.create.users({}));

			expect(DurableORMQueryError.is(error)).toBe(true);
			expect(error?.cause).toBe(cause);
		});
	});

	it.for([
		{
			name: 'returns an `Err` that names a key that the schema does not have, and stores nothing',
			outcome: {
				column: 'items.titel',
				count: 0,
			},
			titel: 'a',
		},
		{
			name: 'leaves out a key that the schema does not have when it is `undefined`, as `set` does',
			outcome: {
				column: '',
				count: 1,
			},
			titel: undefined,
		},
	])('$name', async ({ outcome, titel }, { expect }) => {
		const values = {
			id: 1,
			titel,
			title: 'first',
		};

		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: ITEMS,
				storage,
			});

			const created = orm.create.items(values);

			expect(getError(created)?.message ?? '').toContain(outcome.column);
			expect(orm.query.items().unwrapOr(null)).toHaveLength(outcome.count);
		});
	});
});
