import { describe, it } from 'vite-plus/test';

import { DurableORM, defineSchema } from '#/durable-orm.ts';
import { readIds, readRaw, withStorage } from '#/tests/durable-orm/helpers.ts';

const VOTES = defineSchema({
	votes: {
		id: {
			primaryKey: true,
			type: 'number',
		},
		true: {
			type: 'number',
		},
	},
});

function createVotes(storage: DurableObjectStorage): DurableORM<typeof VOTES> {
	const orm = new DurableORM({
		schema: VOTES,
		storage,
	});
	orm.create.votes({
		id: 1,
		true: 0,
	});
	orm.create.votes({
		id: 2,
		true: 5,
	});

	return orm;
}

describe('column with the key `true`', () => {
	it('does not hide rows from `query`', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = createVotes(storage);

			expect(readIds(orm.query.votes())).toEqual([1, 2]);
			expect(
				readIds(
					orm.query.votes({
						where: {
							id: 1,
						},
					}),
				),
			).toEqual([1]);
		});
	});

	it('does not keep rows from `delete`', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = createVotes(storage);

			const deleted = orm.delete.votes({
				where: {},
			});

			expect(readIds(deleted)).toEqual([1, 2]);
			expect(readRaw(storage, 'SELECT id FROM votes')).toEqual([]);
		});
	});

	it('does not keep rows from `update`', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = createVotes(storage);

			const updated = orm.update.votes({
				set: {
					true: 7,
				},
				where: {},
			});

			expect(readIds(updated)).toEqual([1, 2]);
		});
	});
});
