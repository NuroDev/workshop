import { Result } from 'better-result';
import { describe, it } from 'vite-plus/test';
import { z } from 'zod';

import { DurableKV, DurableKVValidationError } from '#/durable-kv.ts';
import {
	createEntries,
	UNCLONEABLE_PRESENCE,
	withStorage,
} from '#/tests/durable-kv/helpers.ts';
import type { KEYS } from '#/tests/durable-kv/helpers.ts';
import { getError } from '#/tests/helpers.ts';

function putUncloneable(kv: DurableKV<typeof KEYS>): Result<void, unknown> {
	return Result.try(() => {
		kv.put.presence('1', UNCLONEABLE_PRESENCE);
	});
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
			createEntries(context);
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

			kv.put.name('Al');

			expect(storage.kv.get('name')).toBe('Al');
		});
	});
});

describe('storage failure', () => {
	it('throws for a value that cannot be cloned, and stores nothing', async ({
		expect,
	}) => {
		await withStorage(({ kv, storage }) => {
			const outcome = putUncloneable(kv);

			expect(getError(outcome)).toMatchObject({
				cause: {
					name: 'DataCloneError',
				},
			});
			expect(storage.kv.get('app:presence:1')).toBeUndefined();
		});
	});

	it('throws for a `limit` that the storage rejects', async ({ expect }) => {
		const listing = withStorage(({ kv }) => {
			kv.list.presence({
				limit: 0,
			});
		});

		await expect(listing).rejects.toThrow(TypeError);
	});
});
