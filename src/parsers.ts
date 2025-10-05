import type { z } from 'zod';

import { BASE_VLR_URL } from '~/constants';
import type { EventSchema } from '~/schemas';
import { parseHtml } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getCompletedEvents(): Promise<Array<z.infer<typeof EventSchema>>> {
	const eventsUrl = new URL('/events', BASE_VLR_URL);
	const response = await fetch(eventsUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
	const _doc = parseHtml(html);

	const events: Array<z.infer<typeof EventSchema>> = [];

	// TODO(@nurodev): Add DOM parsing logic

	return events;
}

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getEvents(): Promise<Array<z.infer<typeof EventSchema>>> {
	const eventsUrl = new URL('/events', BASE_VLR_URL);
	const response = await fetch(eventsUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
	const _doc = parseHtml(html);

	const events: Array<z.infer<typeof EventSchema>> = [];

	// TODO(@nurodev): Add DOM parsing logic

	return events;
}
