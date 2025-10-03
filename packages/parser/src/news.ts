import type { NewsSchema } from '@valor/schema';
import { load as parseHtml } from 'cheerio';
import type { z } from 'zod';

import { BASE_VLR_URL } from './constants';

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
	const $ = parseHtml(html);

	const articles: Array<z.infer<typeof NewsSchema>> = [];
	const elements = $('a.wf-module-item').toArray();

	for (const element of elements) {
		const $el = $(element);

		const contentDiv = $el.find('div[style*="flex: 1"]');
		const metaText = contentDiv.find('.ge-text-light').text().trim();
		const metaParts = metaText.split('•').map((s) => s.trim());

		const author = metaParts.length > 2 ? metaParts[2].replace('by ', '').trim() : '';

		const date = metaParts.length > 1 ? metaParts[1].trim() : '';

		const description = contentDiv.find('div').eq(1).text().trim();

		const title = contentDiv.find('div').eq(0).text().trim();

		const url = new URL($el.attr('href') || '', BASE_VLR_URL).href;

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
