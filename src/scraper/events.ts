import type { Element } from 'domhandler';
import type { z } from 'zod';

import type { event } from '~/db/zod';
import { vlr } from '~/utils/client';
import {
	getAttribute,
	getText,
	parseHtml,
	querySelector,
	querySelectorAll,
} from '~/utils/dom';
import { EventDateRangeSchema } from '~/utils/zod';

/**
 * Fetches and extracts the start and end dates for a specific event.
 *
 * Parses the event page HTML to locate date information and handles multiple date formats:
 * - Single comma format: "Month Day - Day, Year" (e.g., "January 15 - 20, 2024")
 * - Double comma format: "Month Day, Year - Month Day, Year" (e.g., "January 15, 2024 - January 20, 2024")
 * - TBD format: "Month Day – TBD" (e.g., "Jan 2 – TBD") - end date is null when TBD
 *
 * @param eventId {number} - The unique identifier of the event to fetch dates for.
 *
 * @returns A promise that resolves to an object containing start and end dates, or null if the dates cannot be fetched or parsed.
 */
async function getEventDates(eventId: number): Promise<{
	start: z.infer<typeof event.select>['dateStart'];
	end: z.infer<typeof event.select>['dateEnd'];
} | null> {
	const response = await vlr.event[':id'].$get({
		param: {
			id: eventId.toString(),
		},
	});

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
	const parsedValue = EventDateRangeSchema.safeParse(value);
	if (!parsedValue.success) {
		console.warn('Unexpected date format:', { date: value, id: eventId });
		return null;
	}

	return parsedValue.data;
}

/**
 * Transforms a raw prize pool string into a number or null.
 *
 * @param value - The raw prize pool string (e.g., "$100,000", "TBD", or null).
 *
 * @returns The prize pool as a number, or null if the value is "TBD" or cannot be parsed.
 */
function transformPrizePool(value: string | null): number | null {
	if (!value || value === 'TBD') return null;

	const normalizedValue = value.replace(/[$,]/g, '');
	const parsedValue = Number.parseFloat(normalizedValue);

	return Number.isNaN(parsedValue) ? null : parsedValue;
}

/**
 * Parses events from a column element with a given status.
 *
 * @param column - The DOM element representing the column container.
 * @param status - The status to assign to all events in this column.
 *
 * @returns A promise that resolves to an array of events found in the column.
 */
async function getEventsFromColumn(
	column: Element,
	status: z.infer<typeof event.select>['status'],
): Promise<Array<z.infer<typeof event.select>>> {
	const events = new Array<z.infer<typeof event.select>>();
	const eventElements = querySelectorAll(column, 'a.wf-card.event-item');

	for (const element of eventElements) {
		const href = getAttribute(element, 'href');

		// TODO(@nurodev): Add proper error handling
		if (!href) continue;

		const url = new URL(href, vlr.index.$url());
		const rawId =
			new URLPattern('/event/:id/*', vlr.index.$url().href).exec(url)?.pathname
				.groups.id ?? null;

		// TODO(@nurodev): Add proper error handling
		if (!rawId) continue;
		const id = Number.parseInt(rawId, 10);

		const date = await getEventDates(id);

		const imgEl = querySelector(element, '.event-item-thumb img');
		const logoSrc = imgEl ? getAttribute(imgEl, 'src') || '' : '';
		const logo = logoSrc.startsWith('//') ? `https:${logoSrc}` : logoSrc;

		const prizePoolElement = querySelector(element, '.event-item-inner .mod-prize');
		const rawPrizePool = prizePoolElement ? getText(prizePoolElement).trim() : null;
		const prizePool = transformPrizePool(rawPrizePool);

		const regionElement = querySelector(
			element,
			'.event-item-inner div .mod-location i',
		);

		// Skip events without a region code since it's required
		if (!regionElement?.attribs?.class) {
			console.warn(`Event ${id} is missing a region code, skipping`);
			continue;
		}

		const rawRegionCode = regionElement.attribs.class.replace('flag mod-', '');
		const parsedRegionCode = rawRegionCode as z.infer<
			typeof event.select.shape.regionCode
		>;

		const titleElement = querySelector(element, '.event-item-title');
		const title = titleElement ? getText(titleElement).replace(/\s+/g, ' ') : '';

		events.push({
			dateEnd: date?.end ?? null,
			dateStart: date?.start ?? null,
			id,
			logo,
			prize: prizePool,
			regionCode: parsedRegionCode,
			status,
			title,
			url: url.href,
		});
	}

	return events;
}

/**
 * Fetches and parses events from a specific page number.
 *
 * @param page {number} - The page number to fetch events from.
 *
 * @returns A promise that resolves to an array of events found on the specified page.
 */
async function getPageEvents(page: number): Promise<Array<z.infer<typeof event.select>>> {
	const response = await vlr.events.$get({
		query: {
			page: page.toString(),
		},
	});

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return [];

	const html = await response.text();
	const doc = parseHtml(html);

	const events = new Array<z.infer<typeof event.select>>();
	const columns = querySelectorAll(doc, '.events-container-col');

	for (const column of columns) {
		const labelElement = querySelector(column, '.wf-label');
		const hasUpcomingClass = labelElement?.attribs?.class?.includes('mod-upcoming');
		const hasCompletedClass = labelElement?.attribs?.class?.includes('mod-completed');

		// TODO(@nurodev): Clean this up a bit
		let status: z.infer<typeof event.select>['status'];
		if (hasUpcomingClass) {
			status = 'upcoming';
		} else if (hasCompletedClass) {
			status = 'completed';
		} else {
			console.warn('Unable to determine event column status, skipping');
			continue;
		}

		const columnEvents = await getEventsFromColumn(column, status);
		events.push(...columnEvents);
	}

	return events;
}

/**
 * Fetches the total number of event pages available.
 *
 * @returns A promise that resolves to the number of event pages, or null if the information cannot be fetched.
 */
export async function getNumEventPages(): Promise<number | null> {
	const response = await vlr.events.$get({
		query: {},
	});

	// TODO(@nurodev): Add proper error handling
	if (!response.ok) return null;

	const html = await response.text();
	const doc = parseHtml(html);

	const pagesContainer = querySelector(doc, '.action-container-pages');

	return pagesContainer ? querySelectorAll(pagesContainer, '*').length : 1;
}

/**
 * Fetches and aggregates all events across multiple pages.
 *
 * @param numPages {number} - The number of pages to fetch events from.
 *
 * @returns A promise that resolves to an array of all events.
 */
export async function getEvents(
	numPages: number,
): Promise<Array<z.infer<typeof event.select>>> {
	const events = new Array<z.infer<typeof event.select>>();

	for (let page = 1; page <= numPages; page += 1) {
		const pageEvents = await getPageEvents(page);
		events.push(...pageEvents);

		// To try to avoid getting rate limited
		// TODO(@nurodev): Implement exponential backoff in case of rate limiting
		await new Promise((resolve) => setTimeout(resolve, 1000));
	}

	return events;
}
