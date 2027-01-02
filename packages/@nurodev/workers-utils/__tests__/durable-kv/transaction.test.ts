import { Result } from 'better-result';
import { describe, it } from 'vite-plus/test';

import type { DurableKV } from '#/durable-kv.ts';
import {
	createEntries,
	readIds,
	UNCLONEABLE_PRESENCE,
	withStorage,
} from '#/tests/durable-kv/helpers.ts';
import type { KEYS, TestStorage } from '#/tests/durable-kv/helpers.ts';
import { getError } from '#/tests/helpers.ts';

function replacePresence(kv: DurableKV<typeof KEYS>): void {
	kv.delete.presence('1');
	kv.put.presence('4', {
		status: 'online',
	});
}

function replaceInTransaction({ kv, storage }: TestStorage): void {
	storage.transactionSync(() => {
		replacePresence(kv);
	});
}

function replaceInFailedTransaction({ kv, storage }: TestStorage): Result<void, unknown> {
	return Result.try(() =>
		storage.transactionSync(() => {
			replacePresence(kv);
			storage.sql.exec('SELECT * FROM a_table_that_does_not_exist');
		}),
	);
}

function replaceThenFailToPut({ kv, storage }: TestStorage): Result<void, unknown> {
	return Result.try(() =>
		storage.transactionSync(() => {
			replacePresence(kv);
			kv.put.presence('5', UNCLONEABLE_PRESENCE);
		}),
	);
}

describe('transaction of the caller', () => {
	it('commits the writes of each operation inside it', async ({ expect }) => {
		await withStorage((context) => {
			createEntries(context);

			replaceInTransaction(context);

			expect(readIds(context.kv.list.presence())).toEqual(['2', '3', '4']);
		});
	});

	it('throws and rolls back when a `put` inside it fails', async ({ expect }) => {
		await withStorage((context) => {
			createEntries(context);

			const outcome = replaceThenFailToPut(context);

			expect(getError(outcome)).toMatchObject({
				cause: {
					name: 'DataCloneError',
				},
			});
			expect(readIds(context.kv.list.presence())).toEqual(['1', '2', '3']);
		});
	});

	it('undoes the writes of each operation when it rolls back', async ({ expect }) => {
		await withStorage((context) => {
			createEntries(context);

			const outcome = replaceInFailedTransaction(context);

			expect(outcome.isErr()).toBe(true);
			expect(readIds(context.kv.list.presence())).toEqual(['1', '2', '3']);
		});
	});
});
