import type { z } from 'zod';

import { EventPrizePoolSchema, EventRegionCodeEnum, type EventSchema } from '~/schemas';
import {
	getAttribute,
	getText,
	parseHtml,
	querySelector,
	querySelectorAll,
} from '~/utils/dom';

const BASE_VLR_URL = 'https://www.vlr.gg';

/**
 * Fetches and extracts the start and end dates for a specific event.
 *
 * Parses the event page HTML to locate date information and handles multiple date formats:
 * - Single comma format: "Month Day - Day, Year" (e.g., "January 15 - 20, 2024")
 * - Double comma format: "Month Day, Year - Month Day, Year" (e.g., "January 15, 2024 - January 20, 2024")
 *
 * @param eventId {number} - The unique identifier of the event to fetch dates for.
 *
 * @returns A promise that resolves to an object containing start and end dates, or null if the dates cannot be fetched or parsed.
 */
async function getEventDates(
	eventId: number,
): Promise<{ start: Date; end: Date } | null> {
	const eventUrl = new URL(`/event/${eventId}`, BASE_VLR_URL);
	const response = await fetch(eventUrl);

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return null;

	const html = await response.text();
	const doc = parseHtml(html);

	const [dateElement] = querySelector(
		doc,
		'.event-desc-items .event-desc-item .event-desc-item-value',
	)?.children ?? [null];
	if (!dateElement) return null;

	// @ts-expect-error The `data` property does exist but is not typed
	const data = dateElement.data;
	const value = (data as string)?.trim() ?? null;

	const numCommas = (value?.match(/,/g) ?? []).length;
	switch (numCommas) {
		case 1: {
			const regex = /(\w+)\s+(\d+)\s*-\s*(\d+),\s*(\d{4})/;
			const match = value.match(regex);
			if (!match) {
				console.warn('Unexpected date format:', value);
				return null;
			}

			const [_, month, startDay, endDay, year] = match;
			return {
				start: new Date(`${month} ${startDay}, ${year}`),
				end: new Date(`${month} ${endDay}, ${year}`),
			};
		}
		case 2: {
			const [start, end] = value.split(' - ');
			return {
				start: new Date(start),
				end: new Date(end),
			};
		}
		default: {
			console.warn('Unexpected date format:', value);
			return null;
		}
	}
}

/**
 * Fetches and parses events from a specific page number.
 *
 * @param page {number} - The page number to fetch events from.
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
		const rawId =
			new URLPattern('/event/:id/*', BASE_VLR_URL).exec(url)?.pathname.groups.id ??
			null;

		// TODO(@nurodev): Add proper error handling
		if (!rawId) continue;
		const id = Number.parseInt(rawId, 10);

		const date = await getEventDates(id);

		const imgEl = querySelector(element, '.event-item-thumb img');
		const logoSrc = imgEl ? getAttribute(imgEl, 'src') || '' : '';
		const logo = logoSrc.startsWith('//') ? `https:${logoSrc}` : logoSrc;

		const prizePoolElement = querySelector(element, '.event-item-inner .mod-prize');
		const rawPrizePool = prizePoolElement ? getText(prizePoolElement).trim() : null;
		const parsedPrizePool = EventPrizePoolSchema.safeParse(rawPrizePool);
		const prizePool = parsedPrizePool.success ? parsedPrizePool.data : null;

		const regionElement = querySelector(
			element,
			'.event-item-inner div .mod-location i',
		);
		const rawRegion = regionElement?.attribs.class.replace('flag mod-', '') ?? null;
		const parsedRegion = EventRegionCodeEnum.safeParse(rawRegion);
		const regionCode = parsedRegion.success ? parsedRegion.data : null;
		const region = regionCode ? { code: regionCode } : null;

		const titleElement = querySelector(element, '.event-item-title');
		const title = titleElement ? getText(titleElement) : '';

		events.push({
			date,
			id,
			logo,
			prize: prizePool,
			region,
			status: 'completed',
			title,
			url: url.href,
		});
	}

	return events;
}

// TODO(@nurodev): Add JSDoc comments and examples for all functions
export async function getEvents(): Promise<Array<z.infer<typeof EventSchema>>> {
	// const eventsUrl = new URL('/events', BASE_VLR_URL);
	// const response = await fetch(eventsUrl);

	// // TODO(@nurodev): Add proper error handling
	// if (!response.ok) return [];

	// const html = await response.text();
	// const doc = parseHtml(html);

	// const pagesContainer = querySelector(doc, '.action-container-pages');
	// const numPages = pagesContainer ? querySelectorAll(pagesContainer, '*').length : 1;

	// const events = await Promise.all(
	// 	Array.from({ length: numPages }, (_, i) => i + 1).map((page) =>
	// 		getPageEvents(page),
	// 	),
	// );

	// return events.flat();

	return getPageEvents(1);
}
