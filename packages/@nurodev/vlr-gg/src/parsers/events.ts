import { Result } from 'better-result';
import type { Element } from 'domhandler';

import { MarkupError } from '#/errors.ts';
import {
	find,
	findAll,
	parsePage,
	readFlag,
	readId,
	readText,
	readUrl,
} from '#/lib/dom.ts';
import type { EventListItem, EventStatus } from '#/types.ts';

const LIST_SELECTOR = 'div.events-container';

const STATUSES: Readonly<Record<string, EventStatus>> = {
	completed: 'completed',
	ongoing: 'ongoing',
	upcoming: 'upcoming',
};

/**
 * Parses the list of events, `/events`.
 *
 * @param html The HTML of the page
 * @returns The events, none when no event fits the filters of the page, or a
 *   {@link MarkupError} when the page has no list
 */
export function parseEvents(html: string): Result<Array<EventListItem>, MarkupError> {
	const list = find(parsePage(html), LIST_SELECTOR);
	if (!list) {
		return Result.err(
			new MarkupError({
				page: 'events',
				selector: LIST_SELECTOR,
			}),
		);
	}

	return Result.ok(findAll(list, 'a.event-item').flatMap(parseItem));
}

function parseItem(item: Element): Array<EventListItem> {
	const id = readId(item);
	const title = readText(find(item, 'div.event-item-title'));
	const url = readUrl(item, 'href');
	if (id === null || title === null || url === null) return [];

	const status = readText(find(item, 'span.event-item-desc-item-status')) ?? '';
	return [
		{
			dates: readDetail(find(item, 'div.event-item-desc-item.mod-dates')),
			id,
			logo: readUrl(find(item, 'img'), 'src'),
			prize: readDetail(find(item, 'div.event-item-desc-item.mod-prize')),
			region: readFlag(item),
			status: STATUSES[status.toLowerCase()] ?? 'upcoming',
			title,
			url,
		},
	];
}

function readDetail(detail: Element | undefined): string | null {
	const text = readText(detail)?.replace(/\s*(?:Dates|Prize(?: Pool)?)$/u, '');
	return text === undefined || text === '' ? null : text;
}
