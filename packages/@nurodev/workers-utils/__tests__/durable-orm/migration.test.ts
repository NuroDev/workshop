import { describe, it } from 'vite-plus/test';

import { DurableORM } from '#/durable-orm.ts';
import {
	CREATED_AT,
	ITEMS,
	TASKS,
	createItems,
	readColumnNames,
	readIds,
	readRaw,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';

describe('migration', () => {
	it('keeps the rows when the object starts again with the same schema', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			createItems(storage);

			const orm = new DurableORM({
				schema: ITEMS,
				storage,
			});

			expect(orm.migration.isOk()).toBe(true);
			expect(readIds(orm.query.items())).toEqual([1]);
		});
	});

	it('adopts a table that already has the columns of the schema', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			storage.sql.exec(
				'CREATE TABLE items (id REAL PRIMARY KEY NOT NULL, title TEXT NOT NULL)',
			);
			storage.sql.exec("INSERT INTO items VALUES (1, 'first')");

			const orm = new DurableORM({
				schema: ITEMS,
				storage,
			});

			expect(orm.query.items().unwrapOr(null)).toEqual([
				{
					id: 1,
					title: 'first',
				},
			]);
		});
	});

	it('adds an optional column, which is `null` on the old rows', async ({ expect }) => {
		await withStorage((storage) => {
			createItems(storage);

			const orm = new DurableORM({
				schema: {
					items: {
						...ITEMS.items,
						note: {
							optional: true,
							type: 'string',
						},
					},
				},
				storage,
			});

			expect(orm.query.items().unwrapOr(null)).toEqual([
				{
					id: 1,
					note: null,
					title: 'first',
				},
			]);
		});
	});

	it('adds a column with a literal default, which fills the old rows', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			createItems(storage);

			const orm = new DurableORM({
				schema: {
					items: {
						...ITEMS.items,
						data: {
							default: {
								tags: ["it's"],
							},
							type: 'json',
						},
						dueAt: {
							default: CREATED_AT,
							type: 'date',
						},
						isActive: {
							default: true,
							type: 'boolean',
						},
						limit: {
							default: Number.NEGATIVE_INFINITY,
							type: 'number',
						},
						nothing: {
							default: null,
							optional: true,
							type: 'json',
						},
						status: {
							default: "it's open",
							type: 'string',
						},
					},
				},
				storage,
			});

			expect(orm.query.items().unwrapOr(null)).toEqual([
				{
					data: {
						tags: ["it's"],
					},
					dueAt: CREATED_AT,
					id: 1,
					isActive: true,
					limit: Number.NEGATIVE_INFINITY,
					nothing: null,
					status: "it's open",
					title: 'first',
				},
			]);
		});
	});

	it('adds a unique index to a column that had a plain one', async ({ expect }) => {
		await withStorage((storage) => {
			const indexed = new DurableORM({
				schema: {
					items: {
						...ITEMS.items,
						title: {
							index: true,
							type: 'string',
						},
					},
				},
				storage,
			});
			indexed.create.items({
				id: 1,
				title: 'first',
			});

			const orm = new DurableORM({
				schema: {
					items: {
						...ITEMS.items,
						title: {
							type: 'string',
							unique: true,
						},
					},
				},
				storage,
			});
			const duplicate = orm.create.items({
				id: 2,
				title: 'first',
			});

			expect(orm.migration.isOk()).toBe(true);
			expect(getError(duplicate)?.message).toContain(
				'UNIQUE constraint failed: items.title',
			);
		});
	});

	it('returns the error of a statement that fails, and applies nothing', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			createItems(storage);
			storage.sql.exec("INSERT INTO items VALUES (2, 'first')");

			const { migration } = new DurableORM({
				schema: {
					items: {
						...ITEMS.items,
						note: {
							optional: true,
							type: 'string',
						},
						title: {
							type: 'string',
							unique: true,
						},
					},
				},
				storage,
			});
			const error = getError(migration);

			expect(error?.blocked).toEqual([]);
			expect(error?.cause).toBeInstanceOf(Error);
			expect(error?.message).toContain('UNIQUE constraint failed: items.title');
			expect(readColumnNames(storage, 'items')).toEqual(['id', 'title']);
		});
	});

	it('ignores a table, a column, and an index that the schema does not name', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			const next = {
				items: {
					...ITEMS.items,
					status: {
						default: 'open',
						index: true,
						type: 'string',
					},
				},
				...TASKS,
			} as const;
			const newer = new DurableORM({
				schema: next,
				storage,
			});
			newer.create.items({
				id: 1,
				status: 'done',
				title: 'first',
			});

			const older = new DurableORM({
				schema: ITEMS,
				storage,
			});
			const created = older.create.items({
				id: 2,
				title: 'second',
			});

			expect(older.migration.isOk()).toBe(true);
			expect(created.unwrapOr(null)).toEqual({
				id: 2,
				title: 'second',
			});
			const upgraded = new DurableORM({
				schema: next,
				storage,
			});
			expect(upgraded.query.items().unwrapOr(null)).toMatchObject([
				{
					status: 'done',
				},
				{
					status: 'open',
				},
			]);
			expect(readIds(upgraded.query.tasks())).toEqual([]);
		});
	});
});

describe('index names', () => {
	it('keeps the indexes of `user.session_id` and `user_session.id` apart', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: {
					user: {
						sessionId: {
							index: true,
							type: 'string',
						},
					},
					user_session: {
						id: {
							index: true,
							type: 'string',
						},
					},
				},
				storage,
			});

			expect(orm.migration.isOk()).toBe(true);
			expect(
				readRaw(
					storage,
					"SELECT tbl_name FROM sqlite_master WHERE type = 'index' AND name LIKE 'user%' ORDER BY tbl_name",
				),
			).toEqual([
				{
					tbl_name: 'user',
				},
				{
					tbl_name: 'user_session',
				},
			]);
		});
	});
});
