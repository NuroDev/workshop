import { Result } from 'better-result';
import { describe, it } from 'vite-plus/test';

import { createTasks, readIds, withStorage } from '#/tests/durable-orm/helpers.ts';

type TasksORM = ReturnType<typeof createTasks>;

function replaceTaskInTransaction(storage: DurableObjectStorage, orm: TasksORM): void {
	storage.transactionSync(() => {
		orm.create.tasks({
			id: 4,
			title: 'c',
		});
		orm.delete.tasks({
			where: {
				id: 1,
			},
		});
	});
}

function deleteTasksInFailedTransaction(
	storage: DurableObjectStorage,
	orm: TasksORM,
): Result<void, unknown> {
	return Result.try(() =>
		storage.transactionSync(() => {
			orm.delete.tasks({
				where: {},
			});
			storage.sql.exec('SELECT * FROM a_table_that_does_not_exist');
		}),
	);
}

describe('transaction of the caller', () => {
	it('commits the writes of each operation inside it', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = createTasks(storage);

			replaceTaskInTransaction(storage, orm);

			expect(readIds(orm.query.tasks())).toEqual([2, 3, 4]);
		});
	});

	it('undoes the writes of each operation when it rolls back', async ({ expect }) => {
		await withStorage((storage) => {
			const orm = createTasks(storage);

			const outcome = deleteTasksInFailedTransaction(storage, orm);

			expect(outcome.isErr()).toBe(true);
			expect(readIds(orm.query.tasks())).toEqual([1, 2, 3]);
		});
	});
});
