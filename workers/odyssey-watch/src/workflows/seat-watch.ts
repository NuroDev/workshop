import {
	env,
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import { isAvailable, selectNewlyAvailable } from '~/lib/availability';
import { postAvailabilityMessage } from '~/lib/discord';
import { loadAvailableIds, saveAvailableIds } from '~/lib/state';
import { fetchPerformances } from '~/lib/tnew';

/**
 * Hourly seat watch, triggered by the `schedules` cron on the `SEAT_WATCH`
 * binding (see `wrangler.jsonc`).
 *
 * Reads every performance of The Odyssey's BFI IMAX run with its live seat
 * count, and pings Discord for the ones that have seats now but did not on the
 * previous run — returned tickets, released holds, or a newly on-sale date.
 * Each step retries independently.
 */
export class SeatWatchWorkflow extends WorkflowEntrypoint<Env> {
	async run(_event: WorkflowEvent<unknown>, step: WorkflowStep): Promise<void> {
		const performances = await step.do('fetch-performances', async () => {
			const result = await fetchPerformances();
			if (result.isErr()) throw result.error;

			return result.value;
		});

		const newlyAvailable = await step.do('select-newly-available', async () => {
			const previouslyAvailable = await loadAvailableIds(env.SEAT_STATE);
			return selectNewlyAvailable(performances, previouslyAvailable);
		});

		if (newlyAvailable.length === 0) {
			console.debug(
				`[odyssey-watch] No new seats across ${performances.length} screenings`,
			);
		} else {
			// Notify before persisting: if Discord never accepts the message the
			// workflow fails with state untouched, so the next run tries again
			// rather than silently marking these screenings as already announced.
			await step.do('notify', async () => {
				const result = await postAvailabilityMessage(env, newlyAvailable);
				if (result.isErr()) throw result.error;
			});
		}

		await step.do('save-available', async () => {
			await saveAvailableIds(
				env.SEAT_STATE,
				performances.filter(isAvailable).map((performance) => performance.id),
			);
		});
	}
}
