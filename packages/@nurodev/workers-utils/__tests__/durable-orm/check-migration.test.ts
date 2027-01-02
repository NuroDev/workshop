import { describe, it } from 'vite-plus/test';

import {
	DurableORM,
	DurableORMMigrationError,
	checkMigration,
	defineSchema,
} from '#/durable-orm.ts';
import type { SchemaSnapshot } from '#/durable-orm.ts';
import {
	ITEMS,
	USERS,
	checkVersions,
	createItems,
	startVersions,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';
import usersSnapshot from '#/tests/snapshots/users.schema.snapshot.json' with { type: 'json' };

const ITEMS_SNAPSHOT = {
	items: {
		columns: {
			id: {
				alwaysHadDefault: false,
				everHadDefault: false,
				mayBeMissing: false,
				notNull: true,
				primaryKey: true,
				sqlType: 'REAL',
			},
			title: {
				alwaysHadDefault: false,
				everHadDefault: false,
				mayBeMissing: false,
				notNull: true,
				primaryKey: false,
				sqlType: 'TEXT',
			},
		},
		indexes: {},
	},
} as const satisfies SchemaSnapshot;

const NOTES_SNAPSHOT = {
	notes: {
		columns: {
			body: {
				alwaysHadDefault: false,
				everHadDefault: false,
				mayBeMissing: false,
				notNull: false,
				primaryKey: false,
				sqlType: 'TEXT',
			},
		},
		indexes: {
			notes__body__idx: 'body',
		},
	},
} as const satisfies SchemaSnapshot;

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
		const { id, title } = ITEMS_SNAPSHOT.items.columns;
		const note = NOTES_SNAPSHOT.notes.columns.body;

		const next = checkMigration({
			from: {
				items: {
					columns: {
						id,
						note,
						title,
					},
					indexes: {
						items__note__idx: 'note',
					},
				},
				...NOTES_SNAPSHOT,
			},
			to: {
				items: {
					...ITEMS.items,
					done: {
						default: false,
						type: 'boolean',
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
					done: {
						alwaysHadDefault: true,
						everHadDefault: true,
						mayBeMissing: true,
						notNull: true,
						primaryKey: false,
						sqlType: 'INTEGER',
					},
					id,
					note: {
						...note,
						mayBeMissing: true,
					},
					owner_id: {
						alwaysHadDefault: false,
						everHadDefault: false,
						mayBeMissing: true,
						notNull: false,
						primaryKey: false,
						sqlType: 'TEXT',
					},
					title,
				},
				indexes: {
					items__note__idx: 'note',
					items__owner_id__idx: 'owner_id',
				},
			},
			...NOTES_SNAPSHOT,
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
		{
			column: 'owner_id',
			name: 'two keys that map to one column',
			to: defineSchema({
				items: {
					...ITEMS.items,
					ownerID: {
						optional: true,
						type: 'string',
					},
					ownerId: {
						optional: true,
						type: 'string',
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

	it('accepts a new `unique` on an existing column, which fails on an object that holds duplicates', async ({
		expect,
	}) => {
		const schema = defineSchema({
			items: {
				...ITEMS.items,
				title: {
					type: 'string',
					unique: true,
				},
			},
		});

		await withStorage((storage) => {
			createItems(storage);
			storage.sql.exec("INSERT INTO items VALUES (2, 'first')");

			expect(checkVersions([ITEMS, schema]).isOk()).toBe(true);
			expect(startVersions(storage, [schema]).isErr()).toBe(true);
		});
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
