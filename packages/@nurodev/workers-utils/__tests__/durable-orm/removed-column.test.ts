import { describe, it } from 'vite-plus/test';

import { DurableORM } from '#/durable-orm.ts';
import type { Schema } from '#/durable-orm.ts';
import {
	CREATED_AT,
	ITEMS,
	checkVersions,
	createItems,
	readBlocked,
	readIds,
	startVersions,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';

describe('removed column', () => {
	interface RemovedCase {
		name: string;
		removed: Schema[string][string];
	}

	it.for<RemovedCase>([
		{
			name: 'has no default',
			removed: {
				type: 'string',
			},
		},
		{
			name: 'has a function default',
			removed: {
				default: () => CREATED_AT,
				type: 'date',
			},
		},
	])(
		'blocks the migration when it is required and $name',
		async ({ removed }, { expect }) => {
			const versions = [
				{
					items: {
						...ITEMS.items,
						removed,
					},
				},
				ITEMS,
			];

			await withStorage((storage) => {
				const migration = startVersions(storage, versions);

				expect(readBlocked(migration)).toEqual(['items.removed']);
				expect(getError(migration)?.message).toContain('Restore the column');
				expect(getError(checkVersions(versions))?.blocked).toEqual(
					getError(migration)?.blocked,
				);
			});
		},
	);

	it.for<RemovedCase>([
		{
			name: 'is optional',
			removed: {
				optional: true,
				type: 'string',
			},
		},
		{
			name: 'has a literal default',
			removed: {
				default: 'open',
				type: 'string',
			},
		},
	])(
		'stays in the storage when it $name, and `create` still works',
		async ({ removed }, { expect }) => {
			const older = {
				items: {
					...ITEMS.items,
					removed,
				},
			};

			await withStorage((storage) => {
				startVersions(storage, [older]);

				const orm = new DurableORM({
					schema: ITEMS,
					storage,
				});
				const created = orm.create.items({
					id: 1,
					title: 'first',
				});

				expect(orm.migration.isOk()).toBe(true);
				expect(created.isOk()).toBe(true);
				expect(checkVersions([older, ITEMS]).isOk()).toBe(true);
			});
		},
	);

	it('goes through once your own SQL has dropped it and its index', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			createItems(storage);
			startVersions(storage, [
				{
					items: {
						...ITEMS.items,
						title: {
							index: true,
							type: 'string',
						},
					},
				},
			]);

			storage.sql.exec('DROP INDEX "items__title__idx"');
			storage.sql.exec('ALTER TABLE items DROP COLUMN title');
			const orm = new DurableORM({
				schema: {
					items: {
						id: ITEMS.items.id,
					},
				},
				storage,
			});

			expect(orm.migration.isOk()).toBe(true);
			expect(readIds(orm.query.items())).toEqual([1]);
		});
	});

	it('blocks while it keeps a literal default and a unique index', async ({
		expect,
	}) => {
		const versions = [
			{
				items: {
					...ITEMS.items,
					code: {
						default: 'none',
						type: 'string',
						unique: true,
					},
				},
			},
			ITEMS,
		] as const;

		await withStorage((storage) => {
			const migration = startVersions(storage, versions);

			expect(readBlocked(migration)).toEqual(['items.code']);
			expect(getError(migration)?.message).toContain('drop its index');
			expect(readBlocked(checkVersions(versions))).toEqual(['items.code']);

			storage.sql.exec('DROP INDEX "items__code__unique"');
			const orm = new DurableORM({
				schema: ITEMS,
				storage,
			});
			orm.create.items({
				id: 1,
				title: 'first',
			});
			const second = orm.create.items({
				id: 2,
				title: 'second',
			});

			expect(second.isOk()).toBe(true);
		});
	});

	it('blocks while it is the primary key with a literal default', async ({
		expect,
	}) => {
		const { title } = ITEMS.items;
		const versions = [
			{
				items: {
					id: {
						default: 1,
						primaryKey: true,
						type: 'number',
					},
					title,
				},
			},
			{
				items: {
					title,
				},
			},
		] as const;

		await withStorage((storage) => {
			const migration = startVersions(storage, versions);

			expect(readBlocked(migration)).toEqual(['items.id']);
			expect(getError(migration)?.message).toContain('rebuild the table');
			expect(readBlocked(checkVersions(versions))).toEqual(['items.id']);
		});
	});

	it('blocks while it is unique and an earlier version had a literal default', async ({
		expect,
	}) => {
		const code = {
			optional: true,
			type: 'string',
			unique: true,
		} as const;
		const versions = [
			{
				items: {
					...ITEMS.items,
					code: {
						...code,
						default: 'none',
					},
				},
			},
			{
				items: {
					...ITEMS.items,
					code,
				},
			},
			ITEMS,
		] as const;

		await withStorage((storage) => {
			expect(readBlocked(startVersions(storage, versions))).toEqual(['items.code']);
			expect(readBlocked(checkVersions(versions))).toEqual(['items.code']);
		});
	});

	it('blocks when an earlier version had no default for it', async ({ expect }) => {
		const required = {
			items: {
				...ITEMS.items,
				status: {
					type: 'string',
				},
			},
		} as const;
		const withDefault = {
			items: {
				...ITEMS.items,
				status: {
					default: 'open',
					type: 'string',
				},
			},
		} as const;

		await withStorage((storage) => {
			expect(
				readBlocked(startVersions(storage, [required, withDefault, ITEMS])),
			).toEqual(['items.status']);
			expect(readBlocked(checkVersions([required, withDefault, ITEMS]))).toEqual([
				'items.status',
			]);
			expect(readBlocked(checkVersions([withDefault, required, ITEMS]))).toEqual([
				'items.status',
			]);
		});
	});

	it('leaves a table alone that the schema no longer names', async ({ expect }) => {
		await withStorage((storage) => {
			expect(startVersions(storage, [ITEMS, {}]).isOk()).toBe(true);
			expect(checkVersions([ITEMS, {}]).isOk()).toBe(true);
		});
	});
});
