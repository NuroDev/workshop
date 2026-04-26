import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { scheduled } from '~/scheduled';

import { server } from './mocks/server';

function createController(cron: string): ScheduledController {
	return {
		cron,
		noRetry: () => {},
		scheduledTime: Date.now(),
	} as unknown as ScheduledController;
}

describe('scheduled', () => {
	it('dispatches the hourly task on the `0 * * * *` cron', async () => {
		const handler = vi
			.spyOn(env.MATCH_TRACKER, 'createBatch')
			.mockResolvedValue(
				[] as unknown as Awaited<
					ReturnType<typeof env.MATCH_TRACKER.createBatch>
				>,
			);

		server.use(
			http.get('https://www.vlr.gg/events', () =>
				HttpResponse.html('<html><body></body></html>'),
			),
			http.get('https://www.vlr.gg/matches', () =>
				HttpResponse.html('<html><body></body></html>'),
			),
		);

		await scheduled.scheduled(
			createController('0 * * * *'),
			env,
			{} as ExecutionContext,
		);

		expect(handler).toHaveBeenCalledTimes(1);
		vi.restoreAllMocks();
	});

	it('no-ops on an unregistered cron (logs a warning only)', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const createBatch = vi.spyOn(env.MATCH_TRACKER, 'createBatch');

		await scheduled.scheduled(
			createController('*/5 * * * *'),
			env,
			{} as ExecutionContext,
		);

		expect(createBatch).not.toHaveBeenCalled();
		expect(warn).toHaveBeenCalled();
		vi.restoreAllMocks();
	});
});
