import { Result } from 'better-result';
import {
	extractIdFromUrl,
	getAttribute,
	getText,
	parseHtml,
	querySelector,
	querySelectorAll,
} from '../../dom';
import { normalizeText } from '../shared';
import type { ParsedNewsItem } from '../../types';

/**
 * Parse the VLR.gg /news page HTML into an array of news items.
 */
export function parseNewsList(html: string): Result<Array<ParsedNewsItem>, Error> {
	try {
		const doc = parseHtml(html);
		const newsElements = querySelectorAll(doc, 'a.wf-module-item');
		const items: Array<ParsedNewsItem> = [];

		for (const el of newsElements) {
			const href = getAttribute(el, 'href') ?? '';
			const id = extractIdFromUrl(href);
			if (!id) continue;

			// Title — first div with font-weight: 700
			// Since we can't query by style, get the first div child's text
			const children = querySelectorAll(el, 'div');
			let title = '';
			for (const div of children) {
				const style = getAttribute(div, 'style') ?? '';
				if (style.includes('font-weight: 700')) {
					title = normalizeText(getText(div));
					break;
				}
			}
			if (!title) continue;

			// Region and date from the ge-text-light div
			const metaEl = querySelector(el, 'div.ge-text-light');
			let region: string | undefined;
			let publishedAt: string | undefined;

			if (metaEl) {
				// Region from flag class
				const flagEl = querySelector(metaEl, 'i.flag');
				if (flagEl) {
					const flagClass = getAttribute(flagEl, 'class') ?? '';
					const regionMatch = flagClass.match(/mod-(\w+)/);
					region = regionMatch?.[1];
				}

				// Published date: text contains "• February 9, 2026 •"
				const metaText = getText(metaEl);
				const dateMatch = metaText.match(/•\s*([A-Za-z]+ \d+, \d{4})\s*•/);
				publishedAt = dateMatch?.[1];
			}

			items.push({
				id,
				publishedAt,
				region,
				title,
				url: href,
			});
		}

		return Result.ok(items);
	} catch (error) {
		return Result.err(
			error instanceof Error ? error : new Error('Failed to parse news list'),
		);
	}
}
