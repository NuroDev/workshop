import { describe, it } from 'vite-plus/test';

import { DurableORM, DurableORMMigrationError } from '#/durable-orm.ts';
import type { Schema } from '#/durable-orm.ts';
import {
	ITEMS,
	TASKS,
	createItems,
	readColumnNames,
	readIds,
	readRaw,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';

describe('blocked migration', () => {
	interface BlockedCase {
		column: string;
		columns: Schema[string];
		name: string;
		reason: string;
	}

	it.for<BlockedCase>([
		{
			column: 'added_by',
			columns: {
				addedBy: {
					default: () => 'nobody',
					type: 'string',
				},
			},
			name: 'a new required column without a literal default',
			reason: 'needs a literal `default` or `optional: true`',
		},
		{
			column: 'title',
			columns: {
				title: {
					type: 'number',
				},
			},
			name: 'a changed type',
			reason: 'is stored as TEXT NOT NULL, but the schema declares REAL NOT NULL',
		},
		{
			column: 'title',
			columns: {
				title: {
					optional: true,
					type: 'string',
				},
			},
			name: 'a required column that becomes optional',
			reason: 'is stored as TEXT NOT NULL, but the schema declares TEXT',
		},
		{
			column: 'uuid',
			columns: {
				uuid: {
					default: 'x',
					primaryKey: true,
					type: 'string',
				},
			},
			name: 'a new primary key',
			reason: 'is a new primary key',
		},
		{
			column: 'due_at',
			columns: {
				dueAt: {
					default: new Date('nope'),
					type: 'date',
				},
			},
			name: 'a literal default that cannot be stored',
			reason: 'has a `default` that cannot be stored',
		},
	])(
		'reports $name, and applies nothing',
		async ({ column, columns, reason }, { expect }) => {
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
							...columns,
						},
						...TASKS,
					},
					storage,
				});
				const error = getError(orm.migration);

				expect(DurableORMMigrationError.is(error)).toBe(true);
				expect(error?.blocked).toEqual([
					{
						column,
						reason: expect.stringContaining(reason),
						table: 'items',
					},
				]);
				expect(error?.message).toContain(`\`items.${column}\` `);
				expect(readColumnNames(storage, 'items')).toEqual(['id', 'title']);
				expect(readColumnNames(storage, 'tasks')).toEqual([]);
			});
		},
	);

	it('makes every operation return the same error and change nothing', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			createItems(storage);

			const orm = new DurableORM({
				schema: {
					items: {
						...ITEMS.items,
						title: {
							type: 'number',
						},
					},
				},
				storage,
			});
			const errors = [
				getError(
					orm.delete.items({
						where: {},
					}),
				),
				getError(
					orm.create.items({
						id: 2,
						title: 2,
					}),
				),
				getError(orm.query.items()),
				getError(
					orm.update.items({
						set: {
							id: 3,
						},
						where: {},
					}),
				),
			];

			const error = getError(orm.migration);
			expect(error).toBeDefined();
			expect(new Set([error, ...errors]).size).toBe(1);
			expect(readRaw(storage, 'SELECT * FROM items')).toEqual([
				{
					id: 1,
					title: 'first',
				},
			]);
		});
	});

	it('goes through once your own SQL has rebuilt the table', async ({ expect }) => {
		await withStorage((storage) => {
			createItems(storage);
			const schema = {
				items: {
					...ITEMS.items,
					title: {
						optional: true,
						type: 'string',
					},
				},
			} as const;
			const blocked = new DurableORM({
				schema,
				storage,
			});
			expect(blocked.migration.isErr()).toBe(true);

			storage.sql.exec('ALTER TABLE items RENAME TO items_old');
			storage.sql.exec(
				'CREATE TABLE items (id REAL PRIMARY KEY NOT NULL, title TEXT)',
			);
			storage.sql.exec('INSERT INTO items SELECT id, title FROM items_old');
			const orm = new DurableORM({
				schema,
				storage,
			});

			expect(orm.migration.isOk()).toBe(true);
			expect(readIds(orm.query.items())).toEqual([1]);
		});
	});
});
