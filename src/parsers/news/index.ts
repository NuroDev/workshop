import type { Document } from 'domhandler';

import type { SelectArticles } from '~/db/zod';
import { getNewsIdFromCard } from '~/parsers/news/id';
import { getPublishedAtFromCard } from '~/parsers/news/published-at';
import { getNewsRegionFromCard } from '~/parsers/news/region';
import { getNewsTitleFromCard } from '~/parsers/news/title';
import { getUrlFromCard } from '~/parsers/shared/url';
import { querySelectorAll } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments
export async function parseNewsPage(html: Document): Promise<Array<SelectArticles>> {
	const articles = new Array<SelectArticles>();

	const cards = querySelectorAll(html, 'a.wf-module-item');
	for (const card of cards) {
		const id = getNewsIdFromCard(card);
		if (id === null) continue;

		const region = getNewsRegionFromCard(card);

		articles.push({
			id,
			publishedAt: getPublishedAtFromCard(card),
			regionCode: region.code,
			regionName: region.name,
			title: getNewsTitleFromCard(card),
			url: getUrlFromCard(card),
		});
	}

	return articles;
}
