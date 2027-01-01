import { describe, it } from 'vite-plus/test';

import {
	DurableORM,
	DurableORMMigrationError,
	checkMigration,
	defineSchema,
} from '#/durable-orm.ts';
import { ITEMS, USERS, createItems, withStorage } from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';
import usersSnapshot from '#/tests/snapshots/users.schema.snapshot.json' with { type: 'json' };

const ITEMS_SNAPSHOT = {
	items: {
		columns: {
			id: 'REAL PRIMARY KEY NOT NULL',
			title: 'TEXT NOT NULL',
		},
		indexes: {},
	},
};

describe('checkMigration', () => {
	it('returns the snapshot of a first schema', ({ expect }) => {
		const next = checkMigration({
			from: {},
			to: ITEMS,
		});

		expect(next.unwrapOr(null)).toEqual(ITEMS_SNAPSHOT);
	});

	it('accepts the schema that the stored snapshot holds, and leaves the file as it is', async ({
		expect,
	}) => {
		const next = checkMigration({
			from: usersSnapshot,
			to: USERS,
		});

		expect(next.isOk()).toBe(true);
		await expect(
			`${JSON.stringify(next.unwrapOr(null), null, '\t')}\n`,
		).toMatchFileSnapshot('../snapshots/users.schema.snapshot.json');
	});

	it('adds what is new, and keeps what the schema no longer names', ({ expect }) => {
		const next = checkMigration({
			from: {
				...ITEMS_SNAPSHOT,
				notes: {
					columns: {
						body: 'TEXT',
					},
					indexes: {
						notes__body__idx: 'body',
					},
				},
			},
			to: {
				items: {
					done: {
						default: false,
						type: 'boolean',
					},
					id: {
						primaryKey: true,
						type: 'number',
					},
					ownerId: {
						index: true,
						optional: true,
						type: 'string',
					},
				},
			},
		});

		expect(next.unwrapOr(null)).toEqual({
			items: {
				columns: {
					done: 'INTEGER NOT NULL',
					id: 'REAL PRIMARY KEY NOT NULL',
					owner_id: 'TEXT',
					title: 'TEXT NOT NULL',
				},
				indexes: {
					items__owner_id__idx: 'owner_id',
				},
			},
			notes: {
				columns: {
					body: 'TEXT',
				},
				indexes: {
					notes__body__idx: 'body',
				},
			},
		});
	});

	it.for([
		{
			column: 'owner',
			name: 'a new required column without a literal default',
			to: defineSchema({
				items: {
					...ITEMS.items,
					owner: {
						type: 'string',
					},
				},
			}),
		},
		{
			column: 'title',
			name: 'a column that changes its type',
			to: defineSchema({
				items: {
					...ITEMS.items,
					title: {
						type: 'number',
					},
				},
			}),
		},
		{
			column: 'score',
			name: 'a literal default that cannot be stored',
			to: defineSchema({
				items: {
					...ITEMS.items,
					score: {
						default: Number.NaN,
						type: 'number',
					},
				},
			}),
		},
	])('returns `DurableORMMigrationError` for $name', ({ column, to }, { expect }) => {
		const error = getError(
			checkMigration({
				from: ITEMS_SNAPSHOT,
				to,
			}),
		);

		expect(DurableORMMigrationError.is(error)).toBe(true);
		expect(error?.blocked.map((blocked) => blocked.column)).toEqual([column]);
	});

	it.for([
		{
			expected: false,
			name: 'rejects a change that',
			owner: {
				type: 'string',
			},
		},
		{
			expected: true,
			name: 'accepts a change that',
			owner: {
				optional: true,
				type: 'string',
			},
		},
	] as const)(
		'$name a real object does too',
		async ({ expected, owner }, { expect }) => {
			const schema = defineSchema({
				items: {
					...ITEMS.items,
					owner,
				},
			});

			await withStorage((storage) => {
				createItems(storage);

				const checked = checkMigration({
					from: ITEMS_SNAPSHOT,
					to: schema,
				});
				const orm = new DurableORM({
					schema,
					storage,
				});

				expect(checked.isOk()).toBe(expected);
				expect(orm.migration.isOk()).toBe(expected);
			});
		},
	);
});
