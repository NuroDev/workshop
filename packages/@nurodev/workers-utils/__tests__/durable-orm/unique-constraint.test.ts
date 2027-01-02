import { describe, it } from 'vite-plus/test';

import {
	ITEMS,
	readBlocked,
	readIndexNames,
	startVersions,
	tryCreateDuplicates,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';

describe('`UNIQUE` constraint that your own SQL declared', () => {
	it('makes a column unique without another index', async ({ expect }) => {
		await withStorage((storage) => {
			storage.sql.exec(
				'CREATE TABLE items (id REAL PRIMARY KEY NOT NULL, title TEXT NOT NULL UNIQUE)',
			);

			expect(tryCreateDuplicates(storage)).toEqual([true, false]);
			expect(readIndexNames(storage)).toEqual([]);
		});
	});

	it('blocks a leftover column whose default every new row would repeat', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			storage.sql.exec(
				"CREATE TABLE items (id REAL PRIMARY KEY NOT NULL, title TEXT NOT NULL, code TEXT DEFAULT 'none' UNIQUE)",
			);

			expect(readBlocked(startVersions(storage, [ITEMS]))).toEqual(['items.code']);
		});
	});
});
