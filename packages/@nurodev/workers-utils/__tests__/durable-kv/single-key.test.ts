import { Result } from 'better-result';
import { describe, it } from 'vite-plus/test';
import { z } from 'zod';

import { DurableKV } from '#/durable-kv.ts';
import { withStorage } from '#/tests/durable-kv/helpers.ts';

describe('single key', () => {
	it('returns the value it stored, under the key as written', async ({ expect }) => {
		await withStorage(({ kv, storage }) => {
			const stored = kv.put.gateway({
				failures: 2,
			});

			expect(stored.isOk()).toBe(true);
			expect(kv.get.gateway()).toEqual(
				Result.ok({
					failures: 2,
				}),
			);
			expect(storage.kv.get('app:gateway')).toEqual({
				failures: 2,
			});
		});
	});

	it('is `undefined` when the key is missing', async ({ expect }) => {
		await withStorage(({ kv }) => {
			expect(kv.get.gateway()).toEqual(Result.ok(undefined));
		});
	});

	it('deletes the value, and returns whether it existed', async ({ expect }) => {
		await withStorage(({ kv }) => {
			kv.put.gateway({
				failures: 2,
			});

			expect(kv.delete.gateway()).toEqual(Result.ok(true));
			expect(kv.get.gateway()).toEqual(Result.ok(undefined));
			expect(kv.delete.gateway()).toEqual(Result.ok(false));
		});
	});

	it('keeps a `Date` and a `Map` as they are', async ({ expect }) => {
		await withStorage(({ storage }) => {
			const kv = new DurableKV({
				keys: {
					visits: {
						key: 'visits',
						schema: z.map(z.string(), z.date()),
					},
				},
				storage,
			});
			const visits = new Map([['ada', new Date('2026-01-02T03:04:05.678Z')]]);

			kv.put.visits(visits);

			expect(kv.get.visits()).toEqual(Result.ok(visits));
		});
	});

	it('has no `list`', async ({ expect }) => {
		await withStorage(({ kv }) => {
			expect(Object.keys(kv.list)).toEqual(['presence', 'profile']);
		});
	});
});
