import { env, WorkflowEntrypoint } from 'cloudflare:workers';
import type { WorkflowEvent, WorkflowStep } from 'cloudflare:workers';

import { postJobMessage, toJobNotification } from '#/lib/discord.ts';
import { matchesTrustSafetyLondon } from '#/lib/filter.ts';
import { fetchCloudflareJobs } from '#/lib/greenhouse.ts';
import { IGNORED_KEY, loadIds, saveIds, SEEN_KEY } from '#/lib/state.ts';

/**
 * Daily careers forwarding, triggered by the `schedules` cron on the `CAREERS_FORWARDER`
 * binding (see `cloudflare.config.ts`).
 *
 * Fetches Cloudflare's open roles, keeps the Trust & Safety roles based in
 * London, and posts a Discord notification for any that are both new (never
 * seen) and not user-ignored. Each step retries independently.
 */
export class CareersForwarderWorkflow extends WorkflowEntrypoint<Env> {
	async run(_event: WorkflowEvent<unknown>, step: WorkflowStep): Promise<void> {
		const matched = await step.do('fetch-and-filter', async () => {
			const result = await fetchCloudflareJobs();
			if (result.isErr()) throw result.error;

			return result.value.filter(matchesTrustSafetyLondon).map(toJobNotification);
		});
		if (matched.length === 0) {
			console.debug('[cf-careers-forwarder] No Trust & Safety London roles open');
			return;
		}

		const newJobs = await step.do('select-new', async () => {
			const [seen, ignored] = await Promise.all([
				loadIds(env.CAREERS_STATE, SEEN_KEY),
				loadIds(env.CAREERS_STATE, IGNORED_KEY),
			]);
			return matched.filter((job) => !seen.has(job.id) && !ignored.has(job.id));
		});
		if (newJobs.length === 0) {
			console.debug('[cf-careers-forwarder] No new roles to notify');
			return;
		}

		await step.do('notify', async () => {
			for (const job of newJobs) {
				await postJobMessage(env, job);
			}
		});

		await step.do('save-seen', async () => {
			const seen = await loadIds(env.CAREERS_STATE, SEEN_KEY);
			for (const job of newJobs) seen.add(job.id);
			await saveIds(env.CAREERS_STATE, SEEN_KEY, seen);
		});
	}
}
