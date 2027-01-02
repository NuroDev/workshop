import { describe, it } from 'vite-plus/test';

import { DurableORM, DurableORMQueryError } from '#/durable-orm.ts';
import { JsonValidationError } from '#/json.ts';
import {
	CREATED_AT,
	PROFILES,
	VALUES,
	readColumnNames,
	readRaw,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';

describe('stored values', () => {
	it.for([
		{
			key: 'label',
			raw: "it's",
			storage: 'text',
			value: "it's",
		},
		{
			key: 'score',
			raw: 1.5,
			storage: 'real',
			value: 1.5,
		},
		{
			key: 'isActive',
			raw: 1,
			storage: 'integer',
			value: true,
		},
		{
			key: 'isActive',
			raw: 0,
			storage: 'integer',
			value: false,
		},
		{
			key: 'dueAt',
			raw: 1_767_323_045_678,
			storage: 'integer',
			value: CREATED_AT,
		},
		{
			key: 'data',
			raw: '{"tags":["a"]}',
			storage: 'text',
			value: {
				tags: ['a'],
			},
		},
		{
			key: 'data',
			raw: '123',
			storage: 'text',
			value: 123,
		},
		{
			key: 'data',
			raw: 'true',
			storage: 'text',
			value: true,
		},
		{
			key: 'label',
			raw: '123',
			storage: 'text',
			value: '123',
		},
		{
			key: 'score',
			raw: 2,
			storage: 'real',
			value: 2,
		},
	])(
		'stores `$value` in `$key` as $storage `$raw`',
		async ({ key, raw, storage: type, value }, { expect }) => {
			await withStorage((storage) => {
				const orm = new DurableORM({
					schema: VALUES,
					storage,
				});

				const created = orm.create.values({
					id: 1,
					[key]: value,
				});

				expect(created.unwrapOr(null)).toMatchObject({
					[key]: value,
				});
				const [stored] = readRaw(
					storage,
					'SELECT data, due_at AS dueAt, is_active AS isActive, label, score FROM "values"',
				);
				expect(stored?.[key]).toBe(raw);
				const [types] = readRaw(
					storage,
					'SELECT typeof(data) AS data, typeof(due_at) AS dueAt, typeof(is_active) AS isActive, typeof(label) AS label, typeof(score) AS score FROM "values"',
				);
				expect(types?.[key]).toBe(type);
			});
		},
	);

	it('names each column in snake_case', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: {
					links: {
						avatarURLPath: {
							type: 'string',
						},
						createdAt: {
							type: 'date',
						},
						sha256Hash: {
							type: 'string',
						},
						userID: {
							type: 'string',
						},
					},
				},
				storage,
			});

			expect(orm.migration.isOk()).toBe(true);
			expect(readColumnNames(storage, 'links')).toEqual([
				'avatar_url_path',
				'created_at',
				'sha256_hash',
				'user_id',
			]);
		});
	});

	it('accepts any table and column name', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: {
					'odd "table"; --': {
						'order "by"': {
							index: true,
							type: 'string',
						},
					},
				},
				storage,
			});

			orm.create['odd "table"; --']({
				'order "by"': 'x',
			});

			expect(orm.query['odd "table"; --']().unwrapOr(null)).toEqual([
				{
					'order "by"': 'x',
				},
			]);
		});
	});

	it.for([
		{
			name: 'a `NaN` number',
			values: {
				score: Number.NaN,
			},
		},
		{
			name: 'an invalid date',
			values: {
				dueAt: new Date('nope'),
			},
		},
		{
			name: 'a function as JSON',
			values: {
				data: () => 1,
			},
		},
		{
			name: 'a `bigint` as JSON',
			values: {
				data: 1n,
			},
		},
	])('returns `DurableORMQueryError` for $name', async ({ values }, { expect }) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: VALUES,
				storage,
			});

			const error = getError(
				orm.create.values({
					id: 1,
					...values,
				}),
			);

			expect(DurableORMQueryError.is(error)).toBe(true);
			expect(orm.query.values().unwrapOr(null)).toEqual([]);
		});
	});

	it('types and validates a `json` column by its schema', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: PROFILES,
				storage,
			});
			orm.create.profiles({
				id: 1,
				settings: {
					theme: 'dark',
				},
			});

			const [profile] = orm.query.profiles().unwrapOr([]);
			expect(profile?.settings.theme).toBe('dark');

			storage.sql.exec(`UPDATE profiles SET settings = '{"theme":1}'`);
			const error = getError(orm.query.profiles());

			expect(DurableORMQueryError.is(error)).toBe(true);
			expect(JsonValidationError.is(error?.cause)).toBe(true);
			expect(error?.message).toContain('profiles.settings');
		});
	});

	it('undoes a write whose returned row fails validation', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema: PROFILES,
				storage,
			});
			storage.sql.exec(
				`INSERT INTO profiles (id, settings) VALUES (1, '{"theme":1}')`,
			);

			const deleted = orm.delete.profiles({
				where: {},
			});

			expect(deleted.isErr()).toBe(true);
			expect(readRaw(storage, 'SELECT id FROM profiles')).toEqual([
				{
					id: 1,
				},
			]);
		});
	});
});
