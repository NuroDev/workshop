import { Result } from 'better-result';

import {
	extractIdFromUrl,
	getAttribute,
	getText,
	parseHtml,
	querySelector,
	querySelectorAll,
} from '~/dom';
import { normalizeText, parseEventStatus } from '~/parsers/shared';

import type { ParsedEventListItem } from '~/types';

/**
 * Parses the VLR.gg `/events` page HTML into an array of event list items.
 *
 * Extracts event ID, title, status, prize pool, dates, region, logo,
 * and inferred tier from each `a.event-item` element.
 *
 * @param html - The raw HTML string of the events page.
 *
 * @returns A {@link Result} containing the parsed event items, or an error.
 */
export function parseEventList(html: string): Result<Array<ParsedEventListItem>, Error> {
	try {
		const doc = parseHtml(html);
		const eventElements = querySelectorAll(doc, 'a.event-item');
		const items = new Array<ParsedEventListItem>();

		for (const el of eventElements) {
			const href = getAttribute(el, 'href') ?? '';
			const id = extractIdFromUrl(href);
			if (!id) continue;

			// Title
			const titleEl = querySelector(el, 'div.event-item-title');
			const title = normalizeText(getText(titleEl));
			if (!title) continue;

			// Status
			const statusEl = querySelector(el, 'span.event-item-desc-item-status');
			const statusText = getText(statusEl);
			const status = parseEventStatus(statusText);

			// Prize
			const prizeEl = querySelector(el, 'div.event-item-desc-item.mod-prize');
			const prize = prizeEl
				? normalizeText(getText(prizeEl))
						.replace(/Prize Pool$/i, '')
						.trim()
				: undefined;

			// Dates
			const datesEl = querySelector(el, 'div.event-item-desc-item.mod-dates');
			let dateStart: string | undefined;
			let dateEnd: string | undefined;
			if (datesEl) {
				const datesText = normalizeText(getText(datesEl))
					.replace(/Dates$/i, '')
					.trim();
				const dateParts = datesText.split('—');
				dateStart = dateParts[0]?.trim();
				dateEnd = dateParts[1]?.trim();
			}

			// Region (flag class)
			const regionEl = querySelector(el, 'div.event-item-desc-item.mod-location');
			let region: string | undefined;
			if (regionEl) {
				const flagEl = querySelector(regionEl, 'i.flag');
				if (flagEl) {
					const flagClass = getAttribute(flagEl, 'class') ?? '';
					const regionMatch = flagClass.match(/mod-(\w+)/);
					region = regionMatch?.[1];
				}
			}

			// Logo
			const thumbEl = querySelector(el, 'div.event-item-thumb');
			const thumbImg = thumbEl ? querySelector(thumbEl, 'img') : null;
			const logo = thumbImg ? getAttribute(thumbImg, 'src') : undefined;

			// Tier - we can infer from the section header
			// VLR doesn't put tier directly in the event item,
			// but event URLs sometimes contain VCT/Challengers etc.
			const tier = inferTier(title);

			items.push({
				dateEnd,
				dateStart,
				id,
				logo,
				prize: prize || undefined,
				region,
				status,
				tier,
				title,
				url: href,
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
 * Infers the event tier from its title based on keyword matching.
 *
 * @param title - The event title string.
 *
 * @returns A tier letter (`'S'`–`'C'`), or `undefined` if no tier is inferred.
 */
function inferTier(title: string): string | undefined {
	const lower = title.toLowerCase();
	if (lower.includes('champions')) return 'S';
	if (lower.includes('masters')) return 'S';
	if (lower.includes('vct') && lower.includes('kickoff')) return 'S';
	if (
		lower.includes('vct') &&
		!lower.includes('challengers') &&
		!lower.includes('game changers')
	)
		return 'A';
	if (lower.includes('challengers')) return 'B';
	if (lower.includes('game changers')) return 'C';
	return undefined;
}
