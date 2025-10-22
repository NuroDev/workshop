import type { Document } from 'domhandler';

import type { SelectArticles } from '~/db/zod';
import { getNewsIdFromCard } from '~/parsers/news/id';
import { getPublishedAtFromCard } from '~/parsers/news/published-at';
import { getNewsRegionFromCard } from '~/parsers/news/region';
import { getNewsTitleFromCard } from '~/parsers/news/title';
import { getUrlFromCard } from '~/parsers/shared/url';
import { querySelectorAll } from '~/utils/dom';

/**
 * Parses a news listing page to extract article information.
 *
 * Note: This function fetches individual article pages to extract accurate
 * published dates from the `data-utc-ts` attribute.
 *
 * @param html - The parsed HTML document of a news listing page
 * @returns Promise resolving to array of article objects with all fields
 */
export async function parseNewsPage(html: Document): Promise<Array<SelectArticles>> {
	const articles = new Array<SelectArticles>();

	const cards = querySelectorAll(html, 'a.wf-module-item');
	for (const card of cards) {
		const id = getNewsIdFromCard(card);
		if (id === null) continue;

		const publishedAt = await getPublishedAtFromCard(id);

		articles.push({
			id,
			publishedAt,
			region: getNewsRegionFromCard(card),
			title: getNewsTitleFromCard(card),
			url: getUrlFromCard(card),
		});
	}

	return articles;
}
