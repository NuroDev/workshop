import type { EventSchema } from '@valor/schema';
import type { z } from 'zod';

import { BASE_VLR_URL } from './constants';
import {
	getAttribute,
	getText,
	parseHtml,
	querySelector,
	querySelectorAll,
	removeChildren,
} from './utils/dom';

export function parseCompletedEvents(html: string): Array<z.infer<typeof EventSchema>> {
	const doc = parseHtml(html);

	const events: Array<z.infer<typeof EventSchema>> = [];

	// Find parent of the completed label, then find all event items
	const completedLabel = querySelector(doc, 'div.wf-label.mod-large.mod-completed');
	if (!completedLabel || !completedLabel.parent) return events;

	const elements = querySelectorAll([completedLabel.parent], 'a.wf-card.event-item');

	for (const element of elements) {
		const datesEl = querySelector(element, '.event-item-desc-item.mod-dates');
		const dates = datesEl ? getText(removeChildren(datesEl)) : '';

		const prizeEl = querySelector(element, '.event-item-desc-item.mod-prize');
		const prize = prizeEl ? getText(removeChildren(prizeEl)) : '';

		const flagEl = querySelector(
			element,
			'.event-item-desc-item.mod-location i.flag',
		);
		const region = flagEl
			? getAttribute(flagEl, 'class')?.split(' ')[1]?.replace('mod-', '') || ''
			: '';

		const statusEl = querySelector(element, '.event-item-desc-item-status');
		const status = statusEl ? getText(statusEl) : '';

		const imgEl = querySelector(element, '.event-item-thumb img');
		const thumbSrc = imgEl ? getAttribute(imgEl, 'src') || '' : '';
		const thumbnailUrl = thumbSrc.startsWith('//') ? `https:${thumbSrc}` : thumbSrc;

		const titleEl = querySelector(element, '.event-item-title');
		const title = titleEl ? getText(titleEl) : '';

		const href = getAttribute(element, 'href') || '';
		const url = new URL(href, BASE_VLR_URL).href;

		events.push({
			dates,
			prize,
			region,
			status,
			thumbnailUrl,
			title,
			url,
		});
	}

	return events;
}

/**
 * Parses upcoming events from VLR.gg HTML content.
 *
 * @param html - The HTML string containing the events page content
 * @returns An array of validated event objects matching the EventSchema
 *
 * @example
 * ```ts
 * const response = await fetch('https://www.vlr.gg/events');
 * const html = await response.text();
 * const events = parseUpcomingEvents(html);
 * ```
 */
export function parseUpcomingEvents(html: string): Array<z.infer<typeof EventSchema>> {
	const doc = parseHtml(html);

	const events: Array<z.infer<typeof EventSchema>> = [];

	// Find parent of the upcoming label, then find all event items
	const upcomingLabel = querySelector(doc, 'div.wf-label.mod-large.mod-upcoming');
	if (!upcomingLabel || !upcomingLabel.parent) return events;

	const elements = querySelectorAll([upcomingLabel.parent], 'a.wf-card.event-item');

	for (const element of elements) {
		const datesEl = querySelector(element, '.event-item-desc-item.mod-dates');
		const dates = datesEl ? getText(removeChildren(datesEl)) : '';

		const prizeEl = querySelector(element, '.event-item-desc-item.mod-prize');
		const prize = prizeEl ? getText(removeChildren(prizeEl)) : '';

		const flagEl = querySelector(
			element,
			'.event-item-desc-item.mod-location i.flag',
		);
		const region = flagEl
			? getAttribute(flagEl, 'class')?.split(' ')[1]?.replace('mod-', '') || ''
			: '';

		const statusEl = querySelector(element, '.event-item-desc-item-status');
		const status = statusEl ? getText(statusEl) : '';

		const imgEl = querySelector(element, '.event-item-thumb img');
		const thumbSrc = imgEl ? getAttribute(imgEl, 'src') || '' : '';
		const thumbnailUrl = thumbSrc.startsWith('//') ? `https:${thumbSrc}` : thumbSrc;

		const titleEl = querySelector(element, '.event-item-title');
		const title = titleEl ? getText(titleEl) : '';

		const href = getAttribute(element, 'href') || '';
		const url = new URL(href, BASE_VLR_URL).href;

		events.push({
			dates,
			prize,
			region,
			status,
			thumbnailUrl,
			title,
			url,
		});
	}

	return events;
}
