import { Result } from 'better-result';
import { describe, it } from 'vite-plus/test';

import { createPresences, readIds, withStorage } from '#/tests/durable-kv/helpers.ts';

describe('key family', () => {
	it('returns the value of each ID, under the prefix followed by the ID', async ({
		expect,
	}) => {
		await withStorage((context) => {
			const { kv, storage } = context;
			createPresences(context);

			expect(kv.get.presence('1')).toEqual(
				Result.ok({
					status: 'online',
				}),
			);
			expect(kv.get.presence('2')).toEqual(
				Result.ok({
					status: 'idle',
				}),
			);
			expect(storage.kv.get('app:presence:1')).toEqual({
				status: 'online',
			});
		});
	});

	it('is `undefined` for an ID with no value', async ({ expect }) => {
		await withStorage((context) => {
			createPresences(context);

			expect(context.kv.get.presence('4')).toEqual(Result.ok(undefined));
		});
	});

	it('deletes the value of one ID, and returns whether it existed', async ({
		expect,
	}) => {
		await withStorage((context) => {
			const { kv } = context;
			createPresences(context);

			expect(kv.delete.presence('1')).toEqual(Result.ok(true));
			expect(kv.get.presence('1')).toEqual(Result.ok(undefined));
			expect(kv.get.presence('2').unwrapOr(undefined)).toBeDefined();
			expect(kv.delete.presence('1')).toEqual(Result.ok(false));
		});
	});

	it('lists its own values in the order of their IDs, without the prefix', async ({
		expect,
	}) => {
		await withStorage((context) => {
			createPresences(context);

			expect(context.kv.list.presence()).toEqual(
				Result.ok([
					{
						id: '1',
						value: {
							status: 'online',
						},
					},
					{
						id: '2',
						value: {
							status: 'idle',
						},
					},
					{
						id: '3',
						value: {
							status: 'dnd',
						},
					},
				]),
			);
		});
	});

	it('lists nothing when no ID has a value', async ({ expect }) => {
		await withStorage(({ kv }) => {
			expect(kv.list.presence()).toEqual(Result.ok([]));
		});
	});

	it.for([
		{
			expected: ['1', '2'],
			name: '`limit`',
			options: {
				limit: 2,
			},
		},
		{
			expected: ['3', '2', '1'],
			name: '`reverse`',
			options: {
				reverse: true,
			},
		},
		{
			expected: ['3', '2'],
			name: '`limit` and `reverse`',
			options: {
				limit: 2,
				reverse: true,
			},
		},
	])('lists the IDs that $name selects', async ({ expected, options }, { expect }) => {
		await withStorage((context) => {
			createPresences(context);

			const ids = readIds(context.kv.list.presence(options));

			expect(ids).toEqual(expected);
		});
	});
});
