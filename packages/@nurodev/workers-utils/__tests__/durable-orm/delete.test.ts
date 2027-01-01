import { describe, it } from 'vite-plus/test';

import { DurableORMQueryError } from '#/durable-orm.ts';
import { createTasks, readIds, withStorage } from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';

describe('delete', () => {
	it('removes only the rows that match, and returns them', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = createTasks(storage);

			const deleted = orm.delete.tasks({
				where: {
					title: 'b',
				},
			});

			expect(readIds(deleted)).toEqual([1, 3]);
			expect(readIds(orm.query.tasks())).toEqual([2]);
		});
	});

	it('removes every row when `where` is empty', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = createTasks(storage);

			expect(
				readIds(
					orm.delete.tasks({
						where: {},
					}),
				),
			).toEqual([1, 2, 3]);
			expect(readIds(orm.query.tasks())).toEqual([]);
		});
	});

	const misspelled = {
		titel: 'b',
		title: 'b',
	};

	it.for([
		{
			name: 'an `undefined` value',
			where: {
				title: undefined,
			},
		},
		{
			name: 'a column that the schema does not have',
			where: misspelled,
		},
	])('removes nothing when `where` has $name', async ({ where }, { expect }) => {
		await withStorage((storage) => {
			const orm = createTasks(storage);

			const error = getError(
				orm.delete.tasks({
					where,
				}),
			);

			expect(DurableORMQueryError.is(error)).toBe(true);
			expect(readIds(orm.query.tasks())).toEqual([1, 2, 3]);
		});
	});
});
