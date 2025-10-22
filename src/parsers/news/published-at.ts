import type { SelectArticles } from '~/db/zod';
import { vlr } from '~/utils/client';
import { getAttribute, parseHtml, querySelector } from '~/utils/dom';

/**
 * Extracts the published date from a news article by fetching the article page.
 *
 * This function takes an article card element, extracts the article URL,
 * fetches the full article page, and parses the date from the `js-date-toggle`
 * span element's `title` attribute.
 *
 * The title attribute contains a date string like "Oct 21, 2025 at 23:09 BST"
 * which is parsed and converted to UTC.
 *
 * @param id - The ID of the news article
 *
 * @returns Promise resolving to the published date as a Date object in UTC
 *
 * @throws Error if the article URL, date element, or date string is not found/invalid
 *
 * @example
 * ```ts
 * const card = querySelector(html, 'a.wf-module-item');
 * const publishedAt = await getPublishedAtFromCard(card);
 * console.log(publishedAt); // Date object in UTC
 * ```
 */
export async function getPublishedAtFromCard(
	id: number,
): Promise<SelectArticles['publishedAt']> {
	const response = await vlr[':id'].$get({ param: { id: id.toString() } });
	if (!response.ok)
		throw new Error(`Failed to fetch article page: ${response.statusText}`);

	const htmlText = await response.text();
	const html = parseHtml(htmlText);

	const dateElement = querySelector(html, 'span.js-date-toggle');
	if (!dateElement)
		throw new Error(
			'Date element with class "js-date-toggle" not found on article page',
		);

	const dateString = getAttribute(dateElement, 'title');
	if (!dateString || dateString.trim() === '')
		throw new Error('Title attribute not found on date element');

	// Parse date string like "Oct 21, 2025 at 23:09 BST"
	// Remove timezone abbreviation and " at " to get "Oct 21, 2025 23:09"
	const cleanedDate = dateString
		.replace(/\s+at\s+/, ' ')
		.replace(/\s+[A-Z]{2,5}$/, '')
		.trim();

	const parsedDate = new Date(cleanedDate);
	if (Number.isNaN(parsedDate.getTime()))
		throw new Error(`Invalid date format: ${dateString}`);

	return parsedDate;
}
