import { describe, it } from 'vite-plus/test';

import {
	ITEMS,
	UNIQUE_ITEMS,
	createItems,
	createUniqueItems,
	readBlocked,
	readIndexNames,
	startVersions,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';

const { id, title } = ITEMS.items;

describe('index whose name is taken', () => {
	it('blocks a new unique column that has the old name of a renamed one, until you drop the index', async ({
		expect,
	}) => {
		const schema = {
			items: {
				id,
				name: UNIQUE_ITEMS.items.title,
				title: {
					optional: true,
					type: 'string',
					unique: true,
				},
			},
		} as const;

		await withStorage((storage) => {
			createUniqueItems(storage);

			storage.sql.exec('ALTER TABLE items RENAME COLUMN title TO name');
			const blocked = startVersions(storage, [schema]);

			expect(getError(blocked)?.blocked).toEqual([
				{
					column: 'title',
					reason: expect.stringContaining(
						'Run `DROP INDEX "items__title__unique"` before you construct `DurableORM`',
					),
					table: 'items',
				},
			]);

			storage.sql.exec('DROP INDEX "items__title__unique"');

			expect(startVersions(storage, [schema]).isOk()).toBe(true);
			expect(readIndexNames(storage)).toEqual([
				'items__name__unique',
				'items__title__unique',
			]);
		});
	});

	it('blocks an existing column that took the name of a renamed one', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			startVersions(storage, [
				{
					items: {
						id,
						label: {
							optional: true,
							type: 'string',
						},
						title: UNIQUE_ITEMS.items.title,
					},
				},
			]);

			storage.sql.exec('ALTER TABLE items DROP COLUMN label');
			storage.sql.exec('ALTER TABLE items RENAME COLUMN title TO label');
			storage.sql.exec(
				"ALTER TABLE items ADD COLUMN title TEXT NOT NULL DEFAULT ''",
			);
			const schema = {
				items: {
					...UNIQUE_ITEMS.items,
					label: title,
				},
			};

			expect(readBlocked(startVersions(storage, [schema]))).toEqual([
				'items.title',
			]);
		});
	});

	it('blocks a new table while the old one still has the index, and names the old one', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			createUniqueItems(storage);

			storage.sql.exec('ALTER TABLE items RENAME TO items_old');
			const blocked = startVersions(storage, [UNIQUE_ITEMS]);

			expect(readBlocked(blocked)).toEqual(['items.title']);
			expect(getError(blocked)?.message).toContain(
				'a different index on the table `items_old` has that name',
			);
		});
	});

	it('is blocked in any case, because SQLite ignores the case of a name', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			createItems(storage);
			storage.sql.exec('CREATE INDEX "ITEMS__TITLE__UNIQUE" ON items (id)');

			expect(readBlocked(startVersions(storage, [UNIQUE_ITEMS]))).toEqual([
				'items.title',
			]);
		});
	});
});
