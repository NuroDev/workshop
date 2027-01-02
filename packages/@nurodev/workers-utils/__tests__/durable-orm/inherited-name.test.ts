import { describe, it } from 'vite-plus/test';

import { DurableORM, defineSchema } from '#/durable-orm.ts';
import type { InferCreate } from '#/durable-orm.ts';
import { readRaw, withStorage } from '#/tests/durable-orm/helpers.ts';

const RESULTS = defineSchema({
	results: {
		constructor: {
			optional: true,
			type: 'string',
		},
		id: {
			primaryKey: true,
			type: 'number',
		},
	},
});

function toResult(id: number, winner?: string): InferCreate<typeof RESULTS, 'results'> {
	return {
		id,
		...(winner && {
			constructor: winner,
		}),
	};
}

describe('column that is named like a method of every object', () => {
	it('is `null` when `create` leaves it out', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: RESULTS,
				storage,
			});

			const created = orm.create.results(toResult(1));

			expect(created.isOk()).toBe(true);
			expect(readRaw(storage, 'SELECT constructor FROM results')).toEqual([
				{
					constructor: null,
				},
			]);
		});
	});
});
