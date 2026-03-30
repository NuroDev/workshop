import type { EventStatus } from '@valor/database/enums';
import { Result } from 'better-result';
import type { ParsedEventsItem } from '~/types/events';
import {
	extractIdFromUrl,
	extractSlugFromUrl,
	getAttribute,
	getText,
	parseHtml,
	querySelector,
	querySelectorAll,
} from '~/utils/dom';
import {
	extractRegionFromFlag,
	normalizeText,
	normalizeUrl,
	parseEventDateRange,
	parseEventPrize,
	parseEventStatus,
} from '~/utils/shared';

/**
 * Parses the VLR.gg `/events` page HTML into an array of event list items.
 *
 * Extracts event ID, slug, title, status, prize, dates, region, and logo
 * from each `a.event-item` element.
 *
 * @param html - The raw HTML string of the events page.
 *
 * @returns A {@link Result} containing the parsed event items, or an error.
 */
export function parseEvents(html: string): Result<Array<ParsedEventsItem>, Error> {
	try {
		const doc = parseHtml(html);
		const eventElements = querySelectorAll(doc, 'a.event-item');
		const items = new Array<ParsedEventsItem>();

		for (const el of eventElements) {
			const href = getAttribute(el, 'href') ?? '';
			const id = extractIdFromUrl(href);
			if (!id) continue;

			const slug = extractSlugFromUrl(href);

			// Title
			const titleEl = querySelector(el, 'div.event-item-title');
			const title = normalizeText(getText(titleEl));

			// Status
			const statusEl = querySelector(el, 'span.event-item-desc-item-status');
			const status: EventStatus = parseEventStatus(getText(statusEl));

			// Prize
			const prizeEl = querySelector(el, 'div.event-item-desc-item.mod-prize');
			const prizeText = prizeEl ? normalizeText(getText(prizeEl)) : null;
			const prize = prizeText ? stripLabel(prizeText) : null;

			// Dates
			const datesEl = querySelector(el, 'div.event-item-desc-item.mod-dates');
			const datesText = datesEl ? normalizeText(getText(datesEl)) : null;
			const dates = datesText ? stripLabel(datesText) : null;

			// Region
			const flagEl = querySelector(el, 'i.flag');
			const region = extractRegionFromFlag(flagEl);

			// Logo
			const imgEl = querySelector(el, 'img');
			const logoSrc = imgEl ? getAttribute(imgEl, 'src') : undefined;
			const logo = normalizeUrl(logoSrc);

			items.push({
				dates: dates ? parseEventDateRange(dates) : null,
				id,
				logo,
				prize: prize ? parseEventPrize(prize) : null,
				region,
				slug,
				status,
				title,
				url: normalizeUrl(href) ?? href,
			});
		}

		return Result.ok(items);
	} catch (error) {
		return Result.err(
			error instanceof Error ? error : new Error('Failed to parse event list'),
		);
	}
}

/**
 * Strips a trailing label from desc-item text content.
 *
 * The `event-item-desc-item` elements contain both the value and a nested
 * label div (e.g. "Prize", "Dates"). Since `getText` concatenates all text
 * nodes, we need to remove the label portion.
 */
function stripLabel(text: string): string {
	return text.replace(/\s*(Status|Prize Pool|Prize|Dates|Location)\s*$/i, '').trim();
}
