import { describe, it } from 'vite-plus/test';

import { DurableORM } from '#/durable-orm.ts';
import {
	ITEMS,
	UNIQUE_ITEMS,
	createItems,
	createUniqueItems,
	readIndexNames,
	readRaw,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';

describe('table that your own SQL changed while the schema stayed the same', () => {
	it('gets its unique index back after a rebuild', async ({ expect }) => {
		await withStorage((storage) => {
			createUniqueItems(storage);

			storage.sql.exec('ALTER TABLE items RENAME TO items_old');
			storage.sql.exec(
				'CREATE TABLE items (id REAL PRIMARY KEY NOT NULL, title TEXT NOT NULL)',
			);
			storage.sql.exec('INSERT INTO items SELECT id, title FROM items_old');
			storage.sql.exec('DROP TABLE items_old');
			const { migration } = new DurableORM({
				schema: UNIQUE_ITEMS,
				storage,
			});

			expect(migration.isOk()).toBe(true);
			expect(readIndexNames(storage)).toEqual(['items__title__unique']);
			expect(readRaw(storage, 'SELECT * FROM items')).toEqual([
				{
					id: 1,
					title: 'first',
				},
			]);
		});
	});

	it('is created again after it was dropped', async ({ expect }) => {
		await withStorage((storage) => {
			createItems(storage);

			storage.sql.exec('DROP TABLE items');
			const orm = new DurableORM({
				schema: ITEMS,
				storage,
			});

			expect(orm.migration.isOk()).toBe(true);
			expect(orm.query.items().unwrapOr(null)).toEqual([]);
		});
	});
});
