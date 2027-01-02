import { Result } from 'better-result';
import { describe, it } from 'vite-plus/test';

import { DurableORM, defineSchema } from '#/durable-orm.ts';
import {
	CREATED_AT,
	checkVersions,
	readBlocked,
	readRaw,
	startVersions,
	withStorage,
} from '#/tests/durable-orm/helpers.ts';
import { getError } from '#/tests/helpers.ts';

function createWithoutDay(storage: DurableObjectStorage): Result<unknown, unknown> {
	return Result.try(() =>
		readRaw(storage, "INSERT INTO days (note) VALUES ('x') RETURNING *"),
	);
}

describe('`date` primary key', () => {
	const schema = defineSchema({
		days: {
			day: {
				primaryKey: true,
				type: 'date',
			},
			note: {
				optional: true,
				type: 'string',
			},
		},
	});
	const withoutDay: Record<string, null> = {
		day: null,
	};

	it('is not filled with a row number when a row has no value for it', async ({
		expect,
	}) => {
		await withStorage((storage) => {
			const orm = new DurableORM({
				schema,
				storage,
			});

			const created = orm.create.days({
				day: CREATED_AT,
				...withoutDay,
			});

			expect(getError(created)?.message).toContain(
				'NOT NULL constraint failed: days.day',
			);
			expect(readRaw(storage, 'SELECT * FROM days')).toEqual([]);
		});
	});

	it('blocks its own removal because a row without it cannot be stored', async ({
		expect,
	}) => {
		const removed = {
			days: {
				note: schema.days.note,
			},
		};

		await withStorage((storage) => {
			startVersions(storage, [schema]);

			expect(readBlocked(startVersions(storage, [removed]))).toEqual(['days.day']);
			expect(readBlocked(checkVersions([schema, removed]))).toEqual(['days.day']);
			expect(createWithoutDay(storage).isErr()).toBe(true);
		});
	});
});
