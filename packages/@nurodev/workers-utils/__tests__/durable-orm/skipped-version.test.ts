import { describe, it } from 'vite-plus/test';

import type { Schema } from '#/durable-orm.ts';
import {
	ITEMS,
	checkVersions,
	readBlocked,
	startVersions,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';

/**
 * Returns {@link ITEMS} with a `status` column.
 */
function withStatus(status: Schema[string][string]): Schema {
	return {
		items: {
			...ITEMS.items,
			status,
		},
	};
}

describe('object that skips a version of the schema', () => {
	interface SkippedCase {
		name: string;
		skipped: Schema;
		to: Schema;
	}

	it.for<SkippedCase>([
		{
			name: 'removes the default of a column that the skipped version added',
			skipped: withStatus({
				default: 'open',
				type: 'string',
			}),
			to: withStatus({
				type: 'string',
			}),
		},
		{
			name: 'makes a column unique that the skipped version added with a default',
			skipped: withStatus({
				default: 'open',
				type: 'string',
			}),
			to: withStatus({
				default: 'open',
				type: 'string',
				unique: true,
			}),
		},
	])(
		'is blocked by a version that $name, and the check says so',
		async ({ skipped, to }, { expect }) => {
			await withStorage((storage) => {
				expect(readBlocked(startVersions(storage, [ITEMS, to]))).toEqual([
					'items.status',
				]);
				expect(checkVersions([ITEMS, skipped]).isOk()).toBe(true);
				expect(readBlocked(checkVersions([ITEMS, skipped, to]))).toEqual([
					'items.status',
				]);
				expect(readBlocked(checkVersions([ITEMS, skipped, skipped, to]))).toEqual(
					['items.status'],
				);
			});
		},
	);

	it('is blocked when it was created while the schema had no such column', async ({
		expect,
	}) => {
		const first = withStatus({
			default: 'open',
			type: 'string',
		});
		const last = withStatus({
			type: 'string',
		});

		await withStorage((storage) => {
			expect(readBlocked(startVersions(storage, [ITEMS, last]))).toEqual([
				'items.status',
			]);
			expect(checkVersions([first, ITEMS]).isOk()).toBe(true);
			expect(readBlocked(checkVersions([first, ITEMS, last]))).toEqual([
				'items.status',
			]);
		});
	});

	it('migrates when a default goes that the table was created with', async ({
		expect,
	}) => {
		const versions = [
			withStatus({
				default: 'open',
				type: 'string',
			}),
			withStatus({
				type: 'string',
			}),
		];

		await withStorage((storage) => {
			expect(startVersions(storage, versions).isOk()).toBe(true);
			expect(checkVersions(versions).isOk()).toBe(true);
		});
	});
});

describe('new unique column', () => {
	interface UniqueCase {
		blocked: Array<string>;
		name: string;
		status: Schema[string][string];
	}

	it.for<UniqueCase>([
		{
			blocked: ['items.status'],
			name: 'is blocked with a literal default, which every existing row would share',
			status: {
				default: 'open',
				type: 'string',
				unique: true,
			},
		},
		{
			blocked: ['items.status'],
			name: 'is blocked when it is optional but has a literal default',
			status: {
				default: 'open',
				optional: true,
				type: 'string',
				unique: true,
			},
		},
		{
			blocked: [],
			name: 'migrates when it is optional and has no default',
			status: {
				optional: true,
				type: 'string',
				unique: true,
			},
		},
	])('$name', async ({ blocked, status }, { expect }) => {
		const versions = [ITEMS, withStatus(status)];

		await withStorage((storage) => {
			expect(readBlocked(startVersions(storage, versions))).toEqual(blocked);
			expect(readBlocked(checkVersions(versions))).toEqual(blocked);
		});
	});

	it('migrates with a literal default when its table is new too', async ({
		expect,
	}) => {
		const versions = [
			withStatus({
				default: 'open',
				type: 'string',
				unique: true,
			}),
		];

		await withStorage((storage) => {
			expect(startVersions(storage, versions).isOk()).toBe(true);
			expect(checkVersions(versions).isOk()).toBe(true);
		});
	});
});
