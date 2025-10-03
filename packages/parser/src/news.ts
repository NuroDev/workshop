import type { NewsSchema } from '@valor/schema';
import type { z } from 'zod';

import { BASE_VLR_URL } from './constants';
import {
	eq,
	getAttribute,
	getText,
	parseHtml,
	querySelector,
	querySelectorAll,
} from './utils/dom';

/**
 * Parses news articles from VLR.gg HTML content.
 *
 * @param html - The HTML string containing the news page content
 * @returns An array of validated news article objects matching the NewsSchema
 *
 * @example
 * ```ts
 * const response = await fetch('https://www.vlr.gg/news');
 * const html = await response.text();
 * const articles = parseNews(html);
 * ```
 */
export function parseNews(html: string): Array<z.infer<typeof NewsSchema>> {
	const doc = parseHtml(html);

	const articles: Array<z.infer<typeof NewsSchema>> = [];
	const elements = querySelectorAll(doc, 'a.wf-module-item');

	for (const element of elements) {
		// Find the content div with flex: 1 style
		const allDivs = querySelectorAll(element, 'div');
		const contentDiv = allDivs.find((div) =>
			getAttribute(div, 'style')?.includes('flex: 1'),
		);

		if (!contentDiv) continue;

		const metaEl = querySelector(contentDiv, '.ge-text-light');
		const metaText = metaEl ? getText(metaEl) : '';
		const metaParts = metaText.split('•').map((s) => s.trim());

		const author = metaParts.length > 2 ? metaParts[2].replace('by ', '').trim() : '';
		const date = metaParts.length > 1 ? metaParts[1].trim() : '';

		const contentDivs = querySelectorAll(contentDiv, 'div');
		const titleDiv = eq(contentDivs, 0);
		const title = titleDiv ? getText(titleDiv) : '';

		const descDiv = eq(contentDivs, 1);
		const description = descDiv ? getText(descDiv) : '';

		const href = getAttribute(element, 'href') || '';
		const url = new URL(href, BASE_VLR_URL).href;

		articles.push({
			author,
			date,
			description,
			title,
			url,
		});
	}

	return articles;
}
