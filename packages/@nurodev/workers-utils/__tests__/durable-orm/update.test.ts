import { describe, it } from 'vite-plus/test';

import { DurableORMQueryError } from '#/durable-orm.ts';
import { createTasks, readIds, withStorage } from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';

describe('update', () => {
	it('changes only the rows that match, and returns them', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = createTasks(storage);

			const updated = orm.update.tasks({
				set: {
					owner: 'bob',
					title: undefined,
				},
				where: {
					owner: null,
					title: 'b',
				},
			});

			expect(updated.unwrapOr(null)).toEqual([
				{
					id: 3,
					owner: 'bob',
					title: 'b',
				},
			]);
			expect(
				readIds(
					orm.query.tasks({
						where: {
							owner: 'bob',
						},
					}),
				),
			).toEqual([3]);
		});
	});

	it.for([
		{
			name: 'is empty',
			set: {},
		},
		{
			name: 'holds only `undefined`',
			set: {
				owner: undefined,
				title: undefined,
			},
		},
	])(
		'returns the rows that match, unchanged, when `set` $name',
		async ({ set }, { expect }) => {
			await withStorage((storage) => {
				const orm = createTasks(storage);

				const updated = orm.update.tasks({
					set,
					where: {
						title: 'b',
					},
				});

				expect(updated.unwrapOr(null)).toEqual([
					{
						id: 1,
						owner: 'ada',
						title: 'b',
					},
					{
						id: 3,
						owner: null,
						title: 'b',
					},
				]);
			});
		},
	);

	it('rejects an `undefined` value in `where`, also when `set` is empty', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			const orm = createTasks(storage);

			const error = getError(
				orm.update.tasks({
					set: {},
					where: {
						id: undefined,
					},
				}),
			);

			expect(DurableORMQueryError.is(error)).toBe(true);
			expect(error?.message).toContain('tasks.id');
		});
	});

	it('empties a column that is set to `null`', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = createTasks(storage);

			orm.update.tasks({
				set: {
					owner: null,
				},
				where: {},
			});

			expect(
				readIds(
					orm.query.tasks({
						where: {
							owner: null,
						},
					}),
				),
			).toEqual([1, 2, 3]);
		});
	});
});
