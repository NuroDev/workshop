import {
	env,
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import { postLocalEventsMessage } from '~/lib/discord';
import { findLocalEvents, getLocalEventId, SEEN_EVENTS_KEY } from '~/lib/local-events';
import { loadIds, saveIds } from '~/lib/state';

/**
 * Weekly local-activity discovery for Stotfold and nearby towns.
 */
export class LocalEventsWorkflow extends WorkflowEntrypoint<Env> {
	async run(_event: WorkflowEvent<unknown>, step: WorkflowStep): Promise<void> {
		const events = await step.do('search-local-events', async () =>
			findLocalEvents(env.AI),
		);
		if (events.length === 0) {
			console.debug('[secretary] No verified local events found');
			return;
		}

		const newEvents = await step.do('select-new-events', async () => {
			const seen = await loadIds(env.EVENT_STATE, SEEN_EVENTS_KEY);
			return events.filter((event) => !seen.has(getLocalEventId(event)));
		});
		if (newEvents.length === 0) {
			console.debug('[secretary] No new local events to notify');
			return;
		}

		await step.do('notify-local-events', async () => {
			await postLocalEventsMessage(env, newEvents);
		});

		await step.do('save-seen-events', async () => {
			const seen = await loadIds(env.EVENT_STATE, SEEN_EVENTS_KEY);
			for (const event of newEvents) seen.add(getLocalEventId(event));
			await saveIds(env.EVENT_STATE, SEEN_EVENTS_KEY, seen);
		});
	}
}
