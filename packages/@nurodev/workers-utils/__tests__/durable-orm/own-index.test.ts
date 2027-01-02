import { describe, it } from 'vite-plus/test';

import type { Schema } from '#/durable-orm.ts';
import {
	ITEMS,
	checkVersions,
	readIndexNames,
	startVersions,
	tryCreateDuplicates,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';

describe('index that your own SQL made', () => {
	it.for([
		{
			name: 'covers only some rows',
			statement: 'CREATE UNIQUE INDEX custom ON items (title) WHERE id > 10',
		},
		{
			name: 'covers two columns',
			statement: 'CREATE UNIQUE INDEX custom ON items (title, id)',
		},
		{
			name: 'covers an expression',
			statement: 'CREATE UNIQUE INDEX custom ON items (title || id)',
		},
	])(
		'does not make a column unique when it $name',
		async ({ statement }, { expect }) => {
			await withStorage((storage) => {
				startVersions(storage, [ITEMS]);
				storage.sql.exec(statement);

				expect(tryCreateDuplicates(storage)).toEqual([true, false]);
				expect(readIndexNames(storage)).toEqual([
					'custom',
					'items__title__unique',
				]);
			});
		},
	);

	it('makes a column unique under any name, and is not added twice', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			startVersions(storage, [ITEMS]);
			storage.sql.exec('CREATE UNIQUE INDEX custom ON items (title)');

			expect(tryCreateDuplicates(storage)).toEqual([true, false]);
			expect(readIndexNames(storage)).toEqual(['custom']);
		});
	});

	it('does not stand in for the index of a `unique` primary key, which the check also expects', async ({
		expect,
	}) => {
		const versions = [
			{
				codes: {
					code: {
						primaryKey: true,
						type: 'string',
					},
				},
			},
			{
				codes: {
					code: {
						primaryKey: true,
						type: 'string',
						unique: true,
					},
				},
			},
		] as const satisfies Array<Schema>;

		await withStorage((storage) => {
			expect(startVersions(storage, versions).isOk()).toBe(true);
			expect(readIndexNames(storage)).toEqual(['codes__code__unique']);
			expect(checkVersions(versions).unwrapOr(null)?.codes?.code).toMatchObject([
				{
					unique: false,
				},
				{
					unique: true,
				},
			]);
		});
	});
});
