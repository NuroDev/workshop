import type { z } from 'zod';

import { BASE_VLR_URL } from '~/constants';
import { EventPrizePoolSchema, EventRegionEnum, type EventSchema } from '~/schemas';
import { getAttribute, parseHtml, querySelector, querySelectorAll } from '~/utils/dom';

/**
 * Fetches and parses events from a specific page number.
 *
 * @param page - The page number to fetch events from.
 *
 * @returns A promise that resolves to an array of events found on the specified page.
 */
async function getPageEvents(page: number): Promise<Array<z.infer<typeof EventSchema>>> {
	const eventsUrl = new URL('/events', BASE_VLR_URL);
	eventsUrl.searchParams.set('page', page.toString());

	const response = await fetch(eventsUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
	const doc = parseHtml(html);

	const eventElements = querySelectorAll(doc, '.events-container-col a.wf-card');

	const events = new Array<z.infer<typeof EventSchema>>();
	for (const element of eventElements) {
		const href = getAttribute(element, 'href');

		// TODO(@nurodev): Add proper error handling
		if (!href) continue;

		const url = new URL(href, BASE_VLR_URL);
		const id =
			new URLPattern('/event/:id/*', BASE_VLR_URL).exec(url)?.pathname.groups.id ??
			null;

		// TODO(@nurodev): Add proper error handling
		if (!id) continue;

		const prizePoolElement = querySelector(element, '.event-item-inner .mod-prize');
		// @ts-expect-error The `data` property does exist but is not typed
		const rawPrizePool = prizePoolElement?.children[0]?.data?.trim() ?? null;
		const parsedPrizePool = EventPrizePoolSchema.safeParse(rawPrizePool);
		const prizePool = parsedPrizePool.success ? parsedPrizePool.data : null;

		const regionElement = querySelector(
			element,
			'.event-item-inner div .mod-location i',
		);
		const rawRegion = regionElement?.attribs.class.replace('flag mod-', '') ?? null;
		const parsedRegion = EventRegionEnum.safeParse(rawRegion);
		const region = parsedRegion.success ? parsedRegion.data : null;

		events.push({
			id: Number.parseInt(id, 10),
			prizePool,
			region,
			status: 'completed',
			url: url.href,
		});
	}

	return events;
}

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getCompletedEvents(): Promise<Array<z.infer<typeof EventSchema>>> {
	const eventsUrl = new URL('/events', BASE_VLR_URL);
	const response = await fetch(eventsUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
	const doc = parseHtml(html);

	const pagesContainer = querySelector(doc, '.action-container-pages');
	const numPages = pagesContainer ? querySelectorAll(pagesContainer, '*').length : 1;

	const events = await Promise.all(
		Array.from({ length: numPages }, (_, i) => i + 1).map((page) =>
			getPageEvents(page),
		),
	);

	return events.flat();
}

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getUpcomingEvents(): Promise<Array<z.infer<typeof EventSchema>>> {
	const eventsUrl = new URL('/events', BASE_VLR_URL);
	const response = await fetch(eventsUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
	const _doc = parseHtml(html);

	const events = new Array<z.infer<typeof EventSchema>>();

	// TODO(@nurodev): Add DOM parsing logic once some more events are available on VLR.gg

	return events;
}
