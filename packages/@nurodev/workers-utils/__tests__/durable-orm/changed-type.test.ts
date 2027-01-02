import { describe, it } from 'vite-plus/test';

import { DurableORM } from '#/durable-orm.ts';
import type { Schema } from '#/durable-orm.ts';
import {
	CREATED_AT,
	checkVersions,
	readBlocked,
	readRaw,
	startVersions,
	withStatus,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';

interface StoredType {
	type: Schema[string][string]['type'];
	value: unknown;
}

const STORED_TYPES: ReadonlyArray<StoredType> = [
	{
		type: 'boolean',
		value: true,
	},
	{
		type: 'date',
		value: CREATED_AT,
	},
	{
		type: 'json',
		value: 'open',
	},
	{
		type: 'number',
		value: 1.5,
	},
	{
		type: 'string',
		value: 'open',
	},
];

const CHANGES = STORED_TYPES.flatMap(({ type: from, value }) =>
	STORED_TYPES.map(({ type: to }) => ({
		from,
		to,
		value,
	})),
).filter(({ from, to }) => from !== to);

describe('changed type', () => {
	it.for(CHANGES)(
		'is blocked from $from to $to, and the check says so',
		async ({ from, to, value }, { expect }) => {
			const versions = [
				withStatus({
					type: from,
				}),
				withStatus({
					type: to,
				}),
			] as const;

			await withStorage((storage) => {
				const created = new DurableORM({
					schema: versions[0],
					storage,
				}).create.items?.({
					id: 1,
					status: value,
					title: 'first',
				});
				expect(created?.isOk()).toBe(true);
				const rows = readRaw(storage, 'SELECT * FROM items');

				expect(readBlocked(startVersions(storage, [versions[1]]))).toEqual([
					'items.status',
				]);
				expect(readBlocked(checkVersions(versions))).toEqual(['items.status']);
				expect(readRaw(storage, 'SELECT * FROM items')).toEqual(rows);
			});
		},
	);
});
