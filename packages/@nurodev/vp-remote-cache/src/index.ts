import { ScheduleController } from '@nurodev/workers-utils/scheduled';

import { Admission } from '#/lib/admission.ts';
import { cleanup } from '#/lib/cleanup.ts';
import { GithubKeys } from '#/lib/github-keys.ts';
import { LIMITS } from '#/lib/limits.ts';
import { logger } from '#/logger.ts';
import { createApp } from '#/router.ts';

const CLEANUP_SCHEDULE = '*/5 * * * *';

const app = createApp({
	admission: new Admission(),
	keys: new GithubKeys(),
	limits: LIMITS,
});

const schedule = new ScheduleController().task(CLEANUP_SCHEDULE, async ({ env }) => {
	const cleaned = await cleanup(env);
	cleaned.tapError((error) => {
		logger.cleanup.error('Could not clean up', {
			error,
		});
	});
});

/**
 * A Worker that serves the remote cache of Vite+, and cleans up every 5 minutes.
 *
 * The Worker that hosts it must bind `ARTIFACTS`, `CACHE_TOKEN`, and `INDEX`, set the
 * `enable_request_signal` and `nodejs_compat` flags, and run the schedule that the README
 * names. It cleans up on no other schedule.
 *
 * ```ts
 * export { default } from '@nurodev/vp-remote-cache';
 * ```
 */
export default {
	fetch: async (request, env, ctx) => {
		const response = Promise.resolve(app(request, env, ctx));
		// Cloudflare cancels a request when its client disconnects. The handler must still finish,
		// because it gives its slot back at the end.
		ctx.waitUntil(response);
		return response;
	},
	scheduled: schedule.scheduled,
} satisfies ExportedHandler<Cloudflare.Env>;
