import { Result } from 'better-result';

import { BASE_URL } from '#/constants.ts';
import { MarkupError } from '#/errors.ts';
import { find, findAll, parsePage, readFlag, readText, readUrl } from '#/lib/dom.ts';
import type { EventDetails, EventLink } from '#/types.ts';

const TITLE_SELECTOR = 'h1.event-header-main-title';

/**
 * Parses the page of an event.
 *
 * @param html The HTML of the page
 * @param id The id of the event
 * @returns The event, or a {@link MarkupError} when the page is not that of an event
 */
export function parseEvent(html: string, id: number): Result<EventDetails, MarkupError> {
	const page = parsePage(html);

	const title = readText(find(page, TITLE_SELECTOR));
	if (title === null) {
		return Result.err(
			new MarkupError({
				page: 'event',
				selector: TITLE_SELECTOR,
			}),
		);
	}

	const details = new Map(
		findAll(find(page, 'div.event-header-main-meta'), 'div').map((detail) => [
			readText(find(detail, 'div.label')),
			find(detail, 'div.value'),
		]),
	);
	const [series] = findAll(find(page, 'div.event-header-main-bc'), 'a');
	return Result.ok({
		dates: readText(details.get('Dates')),
		id,
		logo: readUrl(find(find(page, 'div.event-header-thumb'), 'img'), 'src'),
		prize: readText(details.get('Prize')),
		region: readFlag(details.get('Region')),
		series: toLink(readText(series), readUrl(series, 'href')).at(0) ?? null,
		stages: findAll(page, 'a.wf-subnav-item').flatMap((stage) =>
			toLink(
				readText(find(stage, 'div.wf-subnav-item-title')),
				readUrl(stage, 'href'),
			),
		),
		subtitle: readText(find(page, 'h2.event-header-main-desc')),
		title,
		url: `${BASE_URL}/event/${id}`,
	});
}

function toLink(name: string | null, url: string | null): Array<EventLink> {
	return name !== null && url !== null
		? [
				{
					name,
					url,
				},
			]
		: [];
}
