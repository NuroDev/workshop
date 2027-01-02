import { describe, it } from 'vite-plus/test';

import { DurableORM, DurableORMQueryError } from '#/durable-orm.ts';
import {
	ITEMS,
	VALUES,
	checkVersions,
	createItems,
	readBlocked,
	readRaw,
	startVersions,
	withStatus,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';

/**
 * Ends in the first half of a surrogate pair, which UTF-8 cannot hold.
 */
const CUT_EMOJI = 'Hi 👋'.slice(0, 4);

describe('string that is not well-formed', () => {
	it('is an `Err` in `create`, `set`, and `where`, and changes nothing', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			createItems(storage);
			const { create, query, update } = new DurableORM({
				schema: ITEMS,
				storage,
			});

			const created = create.items({
				id: 2,
				title: CUT_EMOJI,
			});
			const updated = update.items({
				set: {
					title: CUT_EMOJI,
				},
				where: {},
			});
			const found = query.items({
				where: {
					title: CUT_EMOJI,
				},
			});

			expect(DurableORMQueryError.is(getError(created))).toBe(true);
			expect(DurableORMQueryError.is(getError(updated))).toBe(true);
			expect(DurableORMQueryError.is(getError(found))).toBe(true);
			expect(readRaw(storage, 'SELECT * FROM items')).toEqual([
				{
					id: 1,
					title: 'first',
				},
			]);
		});
	});

	it('blocks the migration and the check as a literal default', async ({ expect }) => {
		const schema = withStatus({
			default: CUT_EMOJI,
			type: 'string',
		});

		await withStorage((storage) => {
			createItems(storage);

			expect(readBlocked(startVersions(storage, [schema]))).toEqual([
				'items.status',
			]);
			expect(readBlocked(checkVersions([ITEMS, schema]))).toEqual(['items.status']);
		});
	});

	it('survives in a `json` column, and a whole emoji in a `string` column', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: VALUES,
				storage,
			});

			const created = orm.create.values({
				data: CUT_EMOJI,
				id: 1,
				label: 'Hi 👋',
			});

			expect(created.unwrapOr(null)).toMatchObject({
				data: CUT_EMOJI,
				label: 'Hi 👋',
			});
		});
	});
});
