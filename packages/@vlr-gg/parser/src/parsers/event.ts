import { Result } from 'better-result';
import type { ParsedEvent, ParsedEventSeries, ParsedEventStage } from '~/types/event';
import type { EventDateRange } from '~/types/events';
import {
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
} from '~/utils/shared';

/**
 * Parses a VLR.gg event detail page HTML into a structured event object.
 *
 * Extracts title, subtitle, logo, dates, prize, region, series info, and stages
 * from the event header and subnav.
 *
 * @param html - The raw HTML string of the event detail page.
 * @param eventId - The VLR.gg event ID (from the URL).
 *
 * @returns A {@link Result} containing the parsed event, or an error.
 */
export function parseEvent(html: string, eventId: number): Result<ParsedEvent, Error> {
	try {
		const doc = parseHtml(html);

		// Title
		const titleEl = querySelector(doc, 'h1.wf-title');
		const title = normalizeText(getText(titleEl));

		// Subtitle
		const subtitleEl = querySelector(doc, 'h2.event-desc-subtitle');
		const subtitle = subtitleEl ? normalizeText(getText(subtitleEl)) : null;

		// Logo
		const thumbEl = querySelector(doc, 'div.event-header-thumb');
		const imgEl = thumbEl ? querySelector(thumbEl, 'img') : null;
		const logoSrc = imgEl ? getAttribute(imgEl, 'src') : undefined;
		const logo = normalizeUrl(logoSrc);

		// Desc items (Dates, Prize, Region)
		const descItems = querySelectorAll(doc, 'div.event-desc-item');
		let dates: EventDateRange | null = null;
		let prize: ParsedEvent['prize'] = null;
		let region: string | null = null;

		for (const item of descItems) {
			const labelEl = querySelector(item, 'div.event-desc-item-label');
			const label = normalizeText(getText(labelEl)).toLowerCase();
			const valueEl = querySelector(item, 'div.event-desc-item-value');

			if (label === 'dates') {
				const datesText = normalizeText(getText(valueEl));
				dates = datesText ? parseEventDateRange(datesText) : null;
				continue;
			}

			if (label === 'prize') {
				const prizeText = normalizeText(getText(valueEl));
				prize = prizeText ? parseEventPrize(prizeText) : null;
				continue;
			}

			if (label === 'region') {
				const flagEl = valueEl ? querySelector(valueEl, 'i.flag') : null;
				region = extractRegionFromFlag(flagEl);
				continue;
			}
		}

		// Series
		const descInner = querySelector(doc, 'div.event-desc-inner');
		const series = parseSeries(descInner);

		// Stages
		const stageElements = querySelectorAll(doc, 'a.wf-subnav-item');
		const stages = new Array<ParsedEventStage>();

		for (const stageEl of stageElements) {
			const href = getAttribute(stageEl, 'href');
			if (!href) continue;

			const nameEl = querySelector(stageEl, 'div.wf-subnav-item-title');
			const name = normalizeText(getText(nameEl));
			if (!name) continue;

			stages.push({
				name,
				url: normalizeUrl(href) ?? href,
			});
		}

		// Build URL from event ID
		const url = `https://www.vlr.gg/event/${eventId}`;

		return Result.ok({
			dates,
			id: eventId,
			logo,
			prize,
			region,
			series,
			stages,
			subtitle: subtitle || null,
			title,
			url,
		});
	} catch (error) {
		return Result.err(
			error instanceof Error ? error : new Error('Failed to parse event detail'),
		);
	}
}

/**
 * Extracts parent series info from the event description inner container.
 *
 * Looks for the first anchor linking to `/series/` within `div.event-desc-inner`.
 */
function parseSeries(
	descInner: ReturnType<typeof querySelector>,
): ParsedEventSeries | null {
	if (!descInner) return null;

	const links = querySelectorAll(descInner, 'a');
	for (const link of links) {
		const href = getAttribute(link, 'href');
		if (!href?.includes('/series/')) continue;

		const name = normalizeText(getText(link));
		if (!name) continue;

		return {
			name,
			url: normalizeUrl(href),
		};
	}

	return null;
}
