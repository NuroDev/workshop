import { createExecutionContext, createScheduledController } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { describe, it, vi } from 'vite-plus/test';

import { createTask, ScheduleController } from '#/scheduled.ts';
import type { ScheduleHandler } from '#/scheduled.ts';

const executionCtx = createExecutionContext();

function noop(): void {}

describe('createTask', () => {
	it('returns the provided handler unchanged', ({ expect }) => {
		const handler = vi.fn<ScheduleHandler>();
		const task = createTask(handler);
		expect(task).toBe(handler);
	});
});

describe('ScheduleController#task', () => {
	it('returns the controller instance for chaining', ({ expect }) => {
		const app = new ScheduleController();
		const result = app.task('0 * * * *', vi.fn());
		expect(result).toBe(app);
	});

	it('registers multiple handlers under the same schedule', async ({ expect }) => {
		const first = vi.fn<ScheduleHandler>();
		const second = vi.fn<ScheduleHandler>();

		const app = new ScheduleController()
			.task('*/30 * * * *', first)
			.task('*/30 * * * *', second);

		const controller = createScheduledController({ cron: '*/30 * * * *' });
		await app.scheduled(controller, env, executionCtx);

		expect(first).toHaveBeenCalledTimes(1);
		expect(second).toHaveBeenCalledTimes(1);
	});
});

describe('ScheduleController#scheduled', () => {
	it('invokes the matching handler with the `controller`, `env`, and `executionCtx`', async ({
		expect,
	}) => {
		const handler = vi.fn<ScheduleHandler>();

		const app = new ScheduleController().task('0 * * * *', handler);
		const controller = createScheduledController({ cron: '0 * * * *' });

		await app.scheduled(controller, env, executionCtx);

		expect(handler).toHaveBeenCalledTimes(1);
		expect(handler).toHaveBeenCalledWith({
			controller,
			env,
			executionCtx,
		});
	});

	it('only invokes handlers whose schedule matches the triggered cron', async ({
		expect,
	}) => {
		const hourly = vi.fn<ScheduleHandler>();
		const daily = vi.fn<ScheduleHandler>();

		const app = new ScheduleController()
			.task('0 * * * *', hourly)
			.task('0 0 * * *', daily);

		const controller = createScheduledController({ cron: '0 * * * *' });
		await app.scheduled(controller, env, executionCtx);

		expect(hourly).toHaveBeenCalledTimes(1);
		expect(daily).not.toHaveBeenCalled();
	});

	it('runs matching handlers in parallel', async ({ expect }) => {
		let resolveFirst: () => void = noop;
		let resolveSecond: () => void = noop;

		const started = new Array<number>();
		const app = new ScheduleController()
			.task('*/5 * * * *', async () => {
				started.push(1);
				return new Promise<void>((resolve) => {
					resolveFirst = resolve;
				});
			})
			.task('*/5 * * * *', async () => {
				started.push(2);
				return new Promise<void>((resolve) => {
					resolveSecond = resolve;
				});
			});

		const controller = createScheduledController({ cron: '*/5 * * * *' });
		const pending = app.scheduled(controller, env, executionCtx);

		// Both handlers should have started synchronously before either resolves.
		expect(started).toEqual([1, 2]);

		resolveFirst();
		resolveSecond();

		await expect(pending).resolves.toBeUndefined();
	});

	it('awaits async handlers before resolving', async ({ expect }) => {
		let completed = false;

		const app = new ScheduleController().task('0 * * * *', async () => {
			await Promise.resolve();
			completed = true;
		});

		const controller = createScheduledController({ cron: '0 * * * *' });
		await app.scheduled(controller, env, executionCtx);

		expect(completed).toBe(true);
	});

	it('no-ops when no handler matches the triggered cron', async ({ expect }) => {
		const handler = vi.fn<ScheduleHandler>();

		const app = new ScheduleController().task('0 * * * *', handler);

		const controller = createScheduledController({ cron: '*/15 * * * *' });
		await app.scheduled(controller, env, executionCtx);

		expect(handler).not.toHaveBeenCalled();
	});
});
