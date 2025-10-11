import { z } from 'zod';

import { vlr } from '~/utils/client';
import { getText, parseHtml, querySelectorAll } from '~/utils/dom';

export const EventTierEnum = z.enum([
	'collegiate',
	'game_changers',
	'offseason',
	't3',
	'vcl',
	'vct',
]);

export const EventTierIdMap = {
	[EventTierEnum.enum.collegiate]: '64',
	[EventTierEnum.enum.game_changers]: '63',
	[EventTierEnum.enum.offseason]: '67',
	[EventTierEnum.enum.t3]: '62',
	[EventTierEnum.enum.vcl]: '61',
	[EventTierEnum.enum.vct]: '60',
} as const;

/**
 * Fetches the total number of event pages for a given tier.
 *
 * @param tierId {string} - The event tier to fetch pages for (e.g., 'all', 'vct', 'vcl', etc.).
 *
 * @returns A promise that resolves to the number of event pages, or null if the information cannot be fetched.
 */
export async function getTotalNumPages(
	tierId: 'all' | (typeof EventTierIdMap)[keyof typeof EventTierIdMap],
): Promise<number> {
	const html = await vlr.events
		.$get({
			query: {
				region: 'all',
				tier: tierId,
			},
		})
		.then((res) => res.text())
		.then(parseHtml);
	const pagesContainer = querySelectorAll(html, '.action-container-pages a');
	const lastPage = pagesContainer[pagesContainer.length - 1];
	const pageText = getText(lastPage);
	return Number.parseInt(pageText, 10);
}
