import type { EventSchema } from '@valor/schema';
import { load as parseHtml } from 'cheerio';
import type { z } from 'zod';

import { BASE_VLR_URL } from './constants';

/**
 * Parses completed events from VLR.gg HTML content.
 *
 * @param html - The HTML string containing the events page content
 * @returns An array of validated event objects matching the EventSchema
 *
 * @example
 * ```ts
 * const response = await fetch('https://www.vlr.gg/events');
 * const html = await response.text();
 * const events = parseCompletedEvents(html);
 * ```
 */
export function parseCompletedEvents(html: string): Array<z.infer<typeof EventSchema>> {
	const $ = parseHtml(html);

	const events: Array<z.infer<typeof EventSchema>> = [];
	const elements = $('div.wf-label.mod-large.mod-completed')
		.parent()
		.find('a.wf-card.event-item')
		.toArray();

	for (const element of elements) {
		const $el = $(element);

		const dates = $el
			.find('.event-item-desc-item.mod-dates')
			.clone()
			.children()
			.remove()
			.end()
			.text()
			.trim();

		const prize = $el
			.find('.event-item-desc-item.mod-prize')
			.clone()
			.children()
			.remove()
			.end()
			.text()
			.trim();

		const region =
			$el
				.find('.event-item-desc-item.mod-location i.flag')
				.attr('class')
				?.split(' ')[1]
				?.replace('mod-', '') || '';

		const status = $el.find('.event-item-desc-item-status').text().trim();

		const thumbSrc = $el.find('.event-item-thumb img').attr('src') || '';
		const thumbnailUrl = thumbSrc.startsWith('//') ? `https:${thumbSrc}` : thumbSrc;

		const title = $el.find('.event-item-title').text().trim();

		const url = new URL($el.attr('href') || '', BASE_VLR_URL).href;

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
	const $ = parseHtml(html);

	const events: Array<z.infer<typeof EventSchema>> = [];
	const elements = $('div.wf-label.mod-large.mod-upcoming')
		.parent()
		.find('a.wf-card.event-item')
		.toArray();

	for (const element of elements) {
		const $el = $(element);

		const dates = $el
			.find('.event-item-desc-item.mod-dates')
			.clone()
			.children()
			.remove()
			.end()
			.text()
			.trim();

		const prize = $el
			.find('.event-item-desc-item.mod-prize')
			.clone()
			.children()
			.remove()
			.end()
			.text()
			.trim();

		const region =
			$el
				.find('.event-item-desc-item.mod-location i.flag')
				.attr('class')
				?.split(' ')[1]
				?.replace('mod-', '') || '';

		const status = $el.find('.event-item-desc-item-status').text().trim();

		const thumbSrc = $el.find('.event-item-thumb img').attr('src') || '';
		const thumbnailUrl = thumbSrc.startsWith('//') ? `https:${thumbSrc}` : thumbSrc;

		const title = $el.find('.event-item-title').text().trim();

		const url = new URL($el.attr('href') || '', BASE_VLR_URL).href;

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
