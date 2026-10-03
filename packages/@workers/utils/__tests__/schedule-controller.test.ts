import { env } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vite-plus/test';

import { createTask, ScheduleController } from '#schedule-controller';

function createController(cron: string): ScheduledController {
	return {
		cron,
		noRetry: () => {},
		scheduledTime: Date.now(),
	} as unknown as ScheduledController;
}

const executionCtx = {} as ExecutionContext;

describe('createTask', () => {
	it('returns the provided handler unchanged', () => {
		const handler = vi.fn();
		expect(createTask(handler)).toBe(handler);
	});
});

describe('ScheduleController#task', () => {
	it('returns the controller instance for chaining', () => {
		const app = new ScheduleController();
		const result = app.task('0 * * * *', vi.fn());
		expect(result).toBe(app);
	});

	it('registers multiple handlers under the same schedule', async () => {
		const app = new ScheduleController();
		const first = vi.fn();
		const second = vi.fn();

		app.task('*/30 * * * *', first).task('*/30 * * * *', second);

		await app.scheduled(createController('*/30 * * * *'), env, executionCtx);

		expect(first).toHaveBeenCalledTimes(1);
		expect(second).toHaveBeenCalledTimes(1);
	});
});

describe('ScheduleController#scheduled', () => {
	it('invokes the matching handler with the `controller`, `env`, and `executionCtx`', async () => {
		const app = new ScheduleController();
		const handler = vi.fn();
		const controller = createController('0 * * * *');

		app.task('0 * * * *', handler);

		await app.scheduled(controller, env, executionCtx);

		expect(handler).toHaveBeenCalledTimes(1);
		expect(handler).toHaveBeenCalledWith({
			controller,
			env,
			executionCtx,
		});
	});

	it('only invokes handlers whose schedule matches the triggered cron', async () => {
		const app = new ScheduleController();
		const hourly = vi.fn();
		const daily = vi.fn();

		app.task('0 * * * *', hourly).task('0 0 * * *', daily);

		await app.scheduled(createController('0 * * * *'), env, executionCtx);

		expect(hourly).toHaveBeenCalledTimes(1);
		expect(daily).not.toHaveBeenCalled();
	});

	it('runs matching handlers in parallel', async () => {
		const app = new ScheduleController();
		const started = new Array<number>();

		let resolveFirst: () => void = () => {};
		let resolveSecond: () => void = () => {};

		app.task('*/5 * * * *', () => {
			started.push(1);
			return new Promise<void>((resolve) => {
				resolveFirst = resolve;
			});
		});
		app.task('*/5 * * * *', () => {
			started.push(2);
			return new Promise<void>((resolve) => {
				resolveSecond = resolve;
			});
		});

		const pending = app.scheduled(createController('*/5 * * * *'), env, executionCtx);

		// Both handlers should have started synchronously before either resolves.
		expect(started).toEqual([1, 2]);

		resolveFirst();
		resolveSecond();

		await expect(pending).resolves.toBeUndefined();
	});

	it('awaits async handlers before resolving', async () => {
		const app = new ScheduleController();
		let completed = false;

		app.task('0 * * * *', async () => {
			await Promise.resolve();
			completed = true;
		});

		await app.scheduled(createController('0 * * * *'), env, executionCtx);

		expect(completed).toBe(true);
	});

	it('logs a warning and no-ops when no handler matches the triggered cron', async () => {
		const app = new ScheduleController();
		const handler = vi.fn();

		app.task('0 * * * *', handler);

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

		await app.scheduled(createController('*/15 * * * *'), env, executionCtx);

		expect(handler).not.toHaveBeenCalled();
		expect(warnSpy).toHaveBeenCalledTimes(1);
		expect(warnSpy.mock.calls[0]?.[0]).toContain('*/15 * * * *');

		warnSpy.mockRestore();
	});
});
