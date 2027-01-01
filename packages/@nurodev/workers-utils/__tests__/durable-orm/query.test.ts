import { describe, it } from 'vite-plus/test';

import { DurableORM } from '#/durable-orm.ts';
import {
	CREATED_AT,
	USERS,
	createTasks,
	readIds,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';

describe('query', () => {
	it.for([
		{
			expected: [1, 2, 3],
			name: 'every row without options',
			options: undefined,
		},
		{
			expected: [1, 3],
			name: 'the rows that equal a value',
			options: {
				where: {
					title: 'b',
				},
			},
		},
		{
			expected: [3],
			name: 'the rows that equal every value',
			options: {
				where: {
					owner: null,
					title: 'b',
				},
			},
		},
		{
			expected: [2, 3],
			name: 'the rows where a column is empty',
			options: {
				where: {
					owner: null,
				},
			},
		},
		{
			expected: [3, 2, 1],
			name: 'the rows in the order of each column in turn',
			options: {
				orderBy: [
					{
						column: 'owner',
						direction: 'asc',
					},
					{
						column: 'title',
						direction: 'desc',
					},
				],
			},
		},
		{
			expected: [3, 2],
			name: 'the first rows up to `limit`',
			options: {
				limit: 2,
				orderBy: [
					{
						column: 'id',
						direction: 'desc',
					},
				],
			},
		},
		{
			expected: [],
			name: 'no rows with a `limit` of 0',
			options: {
				limit: 0,
			},
		},
	] as const)('returns $name', async ({ expected, options }, { expect }) => {
		await withStorage((storage) => {
			const orm = createTasks(storage);

			expect(readIds(orm.query.tasks(options))).toEqual(expected);
		});
	});

	it('finds a row by a date', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: USERS,
				storage,
			});
			orm.create.users({
				email: 'ada@example.com',
			});

			const found = orm.query.users({
				where: {
					createdAt: new Date(CREATED_AT),
				},
			});

			expect(found.unwrapOr(null)).toHaveLength(1);
		});
	});
});
