import { describe, it } from 'vite-plus/test';

import { DurableORMMigrationError, checkMigration, defineSchema } from '#/durable-orm.ts';
import type { SchemaSnapshot } from '#/durable-orm.ts';
import {
	ITEMS,
	USERS,
	checkVersions,
	createItems,
	startVersions,
	withStatus,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';
import usersSnapshot from '#/tests/snapshots/users.schema.snapshot.json' with { type: 'json' };

const TEXT = {
	index: false,
	notNull: false,
	primaryKey: false,
	sqlDefault: null,
	sqlType: 'TEXT',
	unique: false,
} as const;

const ITEMS_SNAPSHOT = {
	items: {
		id: [
			{
				...TEXT,
				notNull: true,
				primaryKey: true,
				sqlType: 'REAL',
			},
		],
		title: [
			{
				...TEXT,
				notNull: true,
			},
		],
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

	it('adds the states that a version leads to, and keeps every state before it', ({
		expect,
	}) => {
		const open = {
			...TEXT,
			notNull: true,
			sqlDefault: "'open'",
		};
		const versions = [
			ITEMS,
			withStatus({
				default: 'open',
				type: 'string',
			}),
			withStatus({
				default: 'done',
				index: true,
				type: 'string',
			}),
		];

		expect(checkVersions(versions).unwrapOr(null)).toEqual({
			items: {
				...ITEMS_SNAPSHOT.items,
				status: [
					null,
					open,
					{
						...open,
						index: true,
						sqlDefault: "'done'",
					},
					{
						...open,
						index: true,
					},
				],
			},
		});
	});

	it('keeps a table and a column that the schema no longer names', ({ expect }) => {
		const from = {
			...ITEMS_SNAPSHOT,
			notes: {
				body: [TEXT],
			},
		};

		expect(
			checkMigration({
				from,
				to: {
					notes: {
						text: {
							optional: true,
							type: 'string',
						},
					},
				},
			}).unwrapOr(null),
		).toEqual({
			...ITEMS_SNAPSHOT,
			notes: {
				body: [TEXT, null],
				text: [null, TEXT],
			},
		});
	});

	it('lists a state once, whatever the order of its keys in the file', ({ expect }) => {
		const [{ index, ...title }] = ITEMS_SNAPSHOT.items.title;
		const reordered = {
			items: {
				...ITEMS_SNAPSHOT.items,
				title: [
					{
						...title,
						index,
					},
				],
			},
		};

		expect(
			checkMigration({
				from: reordered,
				to: ITEMS,
			}).unwrapOr(null),
		).toEqual(ITEMS_SNAPSHOT);
	});

	it('reports each reason once, and suggests only what every object allows', ({
		expect,
	}) => {
		const text = {
			default: 'open',
			type: 'string',
		} as const;
		const versions = [
			ITEMS,
			withStatus(text),
			withStatus({
				...text,
				index: true,
			}),
			withStatus({
				type: 'number',
			}),
		];

		expect(getError(checkVersions(versions))?.blocked).toEqual([
			{
				column: 'status',
				reason: 'cannot be added to an object whose table does not have it yet, because it is required and has no literal `default` to fill the existing rows with. Give it a literal `default` and no `unique`',
				table: 'items',
			},
			{
				column: 'status',
				reason: expect.stringContaining('is stored as TEXT NOT NULL'),
				table: 'items',
			},
		]);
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
});
