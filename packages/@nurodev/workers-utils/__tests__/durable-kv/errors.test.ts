import { matchError } from 'better-result';
import { describe, it } from 'vite-plus/test';
import { z } from 'zod';

import {
	DurableKV,
	DurableKVStorageError,
	DurableKVValidationError,
} from '#/durable-kv.ts';
import type { DurableKVError } from '#/durable-kv.ts';
import { createPresences, withStorage } from '#/tests/durable-kv/helpers.ts';
import { getError } from '#/tests/helpers.ts';

function readPrivateValue(): string {
	return 'a private value';
}

describe('validation', () => {
	it('returns the issues of a stored value that fails its schema', async ({
		expect,
	}) => {
		await withStorage(({ kv, storage }) => {
			storage.kv.put('app:presence:1', {
				status: 7,
			});

			const error = getError(kv.get.presence('1'));

			expect(error).toBeInstanceOf(DurableKVValidationError);
			expect(error).toMatchObject({
				issues: [
					{
						path: ['status'],
					},
				],
				key: 'app:presence:1',
			});
		});
	});

	it('fails a whole `list` for one value that fails its schema', async ({ expect }) => {
		await withStorage((context) => {
			createPresences(context);
			context.storage.kv.put('app:presence:2', 'not a presence');

			const error = getError(context.kv.list.presence());

			expect(error).toBeInstanceOf(DurableKVValidationError);
			expect(error).toMatchObject({
				key: 'app:presence:2',
			});
		});
	});

	it.for([
		{
			name: 'validates asynchronously',
			schema: z.string().refine(async () => true),
		},
		{
			name: 'throws',
			schema: {
				'~standard': {
					validate: () => {
						throw new Error('no validator');
					},
					vendor: 'test',
					version: 1,
				},
			} as const,
		},
	])('returns an error when the schema $name', async ({ schema }, { expect }) => {
		await withStorage(({ storage }) => {
			const kv = new DurableKV({
				keys: {
					name: {
						key: 'name',
						schema,
					},
				},
				storage,
			});
			storage.kv.put('name', 'Ada');

			const error = getError(kv.get.name());

			expect(error).toBeInstanceOf(DurableKVValidationError);
			expect(error).toMatchObject({
				key: 'name',
			});
		});
	});

	it('does not validate on `put`', async ({ expect }) => {
		await withStorage(({ storage }) => {
			const kv = new DurableKV({
				keys: {
					name: {
						key: 'name',
						schema: z.string().min(3),
					},
				},
				storage,
			});

			expect(kv.put.name('Al').isOk()).toBe(true);
			expect(storage.kv.get('name')).toBe('Al');
		});
	});
});

describe('storage failure', () => {
	it('returns an error for a value that cannot be cloned, and stores nothing', async ({
		expect,
	}) => {
		await withStorage(({ storage }) => {
			const kv = new DurableKV({
				keys: {
					callback: {
						key: 'callback',
						schema: z.custom<() => string>(),
					},
				},
				storage,
			});

			const error = getError(kv.put.callback(readPrivateValue));

			expect(error).toBeInstanceOf(DurableKVStorageError);
			expect(error).toMatchObject({
				cause: {
					name: 'DataCloneError',
				},
				key: 'callback',
			});
			expect(error?.message).not.toContain('a private value');
			expect(storage.kv.get('callback')).toBeUndefined();
		});
	});

	it('returns an error for a `limit` that the storage rejects', async ({ expect }) => {
		await withStorage(({ kv }) => {
			const error = getError(
				kv.list.presence({
					limit: 0,
				}),
			);

			expect(error).toBeInstanceOf(DurableKVStorageError);
			expect(error).toMatchObject({
				key: 'app:presence:',
			});
		});
	});

	it('matches exhaustively over `DurableKVError`', ({ expect }) => {
		const errors: Array<DurableKVError> = [
			new DurableKVStorageError({
				cause: 'x',
				key: 'a',
			}),
			new DurableKVValidationError({
				issues: [],
				key: 'a',
			}),
		];

		const tags = errors.map((error) =>
			matchError(error, {
				DurableKVStorageError: () => 'storage',
				DurableKVValidationError: () => 'validation',
			}),
		);

		expect(tags).toEqual(['storage', 'validation']);
	});
});
