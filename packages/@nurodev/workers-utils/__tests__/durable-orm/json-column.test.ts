import type { StandardSchemaV1 } from '@standard-schema/spec';
import { describe, it } from 'vite-plus/test';
import { z } from 'zod';

import { DurableORM, DurableORMQueryError, defineSchema } from '#/durable-orm.ts';
import { JsonValidationError } from '#/json.ts';
import {
	ITEMS,
	checkVersions,
	createItems,
	readIds,
	readRaw,
	startVersions,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';
import { CountSchema, getError } from '#/tests/helpers.ts';

const NOTES = defineSchema({
	notes: {
		extra: {
			optional: true,
			type: 'json',
		},
		id: {
			primaryKey: true,
			type: 'number',
		},
		text: {
			schema: z.string().min(1).nullable(),
			type: 'json',
		},
	},
});

const THROWING_SCHEMA: StandardSchemaV1<string> = {
	'~standard': {
		validate: () => {
			throw new Error('No such theme');
		},
		vendor: 'test',
		version: 1,
	},
};

function createNotes(storage: DurableObjectStorage): DurableORM<typeof NOTES> {
	const orm = new DurableORM({
		schema: NOTES,
		storage,
	});
	orm.create.notes({
		id: 1,
		text: null,
	});
	orm.create.notes({
		extra: {
			a: 1,
		},
		id: 2,
		text: 'hello',
	});

	return orm;
}

describe('`null` in a `json` column', () => {
	it('is the JSON text `null` when required, and `NULL` when optional', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			const orm = createNotes(storage);

			expect(readRaw(storage, 'SELECT text, extra FROM notes')).toEqual([
				{
					extra: null,
					text: 'null',
				},
				{
					extra: '{"a":1}',
					text: '"hello"',
				},
			]);
			const [first] = orm.query.notes().unwrapOr([]);
			expect(first).toEqual({
				extra: null,
				id: 1,
				text: null,
			});
		});
	});

	it.for([
		{
			column: 'extra',
		},
		{
			column: 'text',
		},
	])('is found in `$column` by `where`', async ({ column }, { expect }) => {
		await withStorage((storage) => {
			const orm = createNotes(storage);

			const found = orm.query.notes({
				where: {
					[column]: null,
				},
			});

			expect(readIds(found)).toEqual([1]);
		});
	});

	it('can be the literal default that fills the rows of a new required column', async ({
		expect,
	}) => {
		const schema = defineSchema({
			items: {
				...ITEMS.items,
				note: {
					default: null,
					schema: z.string().nullable(),
					type: 'json',
				},
			},
		});

		await withStorage((storage) => {
			createItems(storage);

			const orm = new DurableORM({
				schema,
				storage,
			});

			expect(orm.query.items().unwrapOr(null)).toEqual([
				{
					id: 1,
					note: null,
					title: 'first',
				},
			]);
			expect(checkVersions([ITEMS, schema]).isOk()).toBe(true);
		});
	});

	it('does not stand in for a required value that `create` leaves out', async ({
		expect,
	}) => {
		const schema = defineSchema({
			items: {
				...ITEMS.items,
				note: {
					type: 'json',
				},
			},
		});

		await withStorage((storage) => {
			const orm = new DurableORM({
				schema,
				storage,
			});

			const error = getError(
				orm.create.items({
					id: 1,
					note: undefined,
					title: 'first',
				}),
			);

			expect(DurableORMQueryError.is(error)).toBe(true);
			expect(error?.message).toContain('items.note');
			expect(orm.query.items().unwrapOr(null)).toEqual([]);
			expect(checkVersions([ITEMS, schema]).isErr()).toBe(true);
		});
	});
});

describe('`json` column in `where`', () => {
	it.for([
		{
			column: 'extra',
			value: {
				a: 1,
			},
		},
		{
			column: 'text',
			value: 'hello',
		},
	])(
		'rejects `$value` for `$column`, and matches nothing',
		async ({ column, value }, { expect }) => {
			await withStorage((storage) => {
				const orm = createNotes(storage);

				const error = getError(
					orm.delete.notes({
						where: {
							[column]: value,
						},
					}),
				);

				expect(DurableORMQueryError.is(error)).toBe(true);
				expect(error?.message).toContain(
					'can compare a `json` column only with `null`',
				);
				expect(readIds(orm.query.notes())).toEqual([1, 2]);
			});
		},
	);
});

describe('value that the `schema` of a `json` column rejects', () => {
	it('makes a write return an `Err`, and is not stored', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = createNotes(storage);

			const created = getError(
				orm.create.notes({
					id: 3,
					text: '',
				}),
			);
			const updated = getError(
				orm.update.notes({
					set: {
						text: '',
					},
					where: {},
				}),
			);

			expect(JsonValidationError.is(created?.cause)).toBe(true);
			expect(JsonValidationError.is(updated?.cause)).toBe(true);
			expect(readRaw(storage, 'SELECT id, text FROM notes')).toEqual([
				{
					id: 1,
					text: 'null',
				},
				{
					id: 2,
					text: '"hello"',
				},
			]);
		});
	});
});

describe('literal default that the `schema` of a `json` column rejects', () => {
	const themeSchema = z.object({
		theme: z.string(),
	});

	it.for([
		{
			name: 'has another type',
			settings: {
				default: {
					theme: 1,
				},
				schema: themeSchema,
				type: 'json',
			},
		},
		{
			name: 'passes only before the `schema` transforms it',
			settings: {
				default: {
					count: 1,
				},
				schema: CountSchema,
				type: 'json',
			},
		},
		{
			name: 'makes the `schema` throw',
			settings: {
				default: 'dark',
				schema: THROWING_SCHEMA,
				type: 'json',
			},
		},
	] as const)(
		'blocks the migration and the check, and leaves the rows readable, when it $name',
		async ({ settings }, { expect }) => {
			const schema = {
				items: {
					...ITEMS.items,
					userSettings: settings,
				},
			};
			const blocked = [
				{
					column: 'user_settings',
					reason: expect.stringContaining(
						'has a `default` that cannot be stored',
					),
					table: 'items',
				},
			];

			await withStorage((storage) => {
				createItems(storage);

				expect(getError(startVersions(storage, [schema]))?.blocked).toEqual(
					blocked,
				);
				expect(getError(checkVersions([ITEMS, schema]))?.blocked).toEqual(
					blocked,
				);
				expect(readRaw(storage, 'SELECT * FROM items')).toEqual([
					{
						id: 1,
						title: 'first',
					},
				]);
			});
		},
	);
});
