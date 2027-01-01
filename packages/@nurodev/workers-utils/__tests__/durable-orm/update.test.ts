import { describe, it } from 'vite-plus/test';

import { createTasks, readIds, withStorage } from '#/tests/durable-orm/helpers.ts';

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
