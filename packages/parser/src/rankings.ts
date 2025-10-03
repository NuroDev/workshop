import type { RankingSchema } from '@valor/schema';
import { load as parseHtml } from 'cheerio';
import type { z } from 'zod';

import { BASE_VLR_URL } from './constants';

/**
 * Parses team rankings from VLR.gg HTML content.
 *
 * @param html - The HTML string containing the rankings page content
 * @returns An array of validated ranking objects matching the RankingSchema
 *
 * @example
 * ```ts
 * const response = await fetch('https://www.vlr.gg/rankings/na');
 * const html = await response.text();
 * const rankings = parseRankings(html);
 * ```
 */
export function parseRankings(html: string): Array<z.infer<typeof RankingSchema>> {
	const $ = parseHtml(html);

	const rankings: Array<z.infer<typeof RankingSchema>> = [];
	const elements = $('tr.wf-card').toArray();

	for (const element of elements) {
		const $el = $(element);

		const country = $el.find('.rank-item-team-country').text().trim();

		const logoSrc = $el.find('.rank-item-team img').attr('src') || '';
		const logoUrl = logoSrc.startsWith('//') ? `https:${logoSrc}` : logoSrc;

		const rank = Number.parseInt($el.find('.rank-item-rank a').text().trim(), 10);

		const rating = Number.parseInt($el.find('.rank-item-rating a').text().trim(), 10);

		const team = $el
			.find('.rank-item-team div')
			.first()
			.clone()
			.children()
			.remove()
			.end()
			.text()
			.trim()
			.replace(/\s+/g, ' ');

		const url = new URL(
			$el.find('.rank-item-team a').attr('href') || '',
			BASE_VLR_URL,
		).href;

		rankings.push({
			country,
			logoUrl,
			rank,
			rating,
			team,
			url,
		});
	}

	return rankings;
}
