import type { RankingSchema } from '@valor/schema';
import type { z } from 'zod';

import { BASE_VLR_URL } from './constants';
import {
	first,
	getAttribute,
	getText,
	parseHtml,
	querySelector,
	querySelectorAll,
	removeChildren,
} from './utils/dom';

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
	const doc = parseHtml(html);

	const rankings: Array<z.infer<typeof RankingSchema>> = [];
	const elements = querySelectorAll(doc, 'tr.wf-card');

	for (const element of elements) {
		const countryEl = querySelector(element, '.rank-item-team-country');
		const country = countryEl ? getText(countryEl) : '';

		const logoEl = querySelector(element, '.rank-item-team img');
		const logoSrc = logoEl ? getAttribute(logoEl, 'src') || '' : '';
		const logoUrl = logoSrc.startsWith('//') ? `https:${logoSrc}` : logoSrc;

		const rankEl = querySelector(element, '.rank-item-rank a');
		const rank = rankEl ? Number.parseInt(getText(rankEl), 10) : 0;

		const ratingEl = querySelector(element, '.rank-item-rating a');
		const rating = ratingEl ? Number.parseInt(getText(ratingEl), 10) : 0;

		const teamDivs = querySelectorAll(element, '.rank-item-team div');
		const teamDiv = first(teamDivs);
		const team = teamDiv ? getText(removeChildren(teamDiv)).replace(/\s+/g, ' ') : '';

		const teamLinkEl = querySelector(element, '.rank-item-team a');
		const href = teamLinkEl ? getAttribute(teamLinkEl, 'href') || '' : '';
		const url = new URL(href, BASE_VLR_URL).href;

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
