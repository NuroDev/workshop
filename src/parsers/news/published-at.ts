import type { Element } from 'domhandler';

import type { SelectArticles } from '~/db/zod';
import { getText, querySelector } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments
export function getPublishedAtFromCard(el: Element): SelectArticles['publishedAt'] {
	const dateElement = querySelector(el, '.ge-text-light');
	if (!dateElement) throw new Error('Date element not found in news card');

	const dateText = getText(dateElement);

	// Format: "• October 14, 2025 • by author"
	// Extract just the date part (remove bullet points and author info)
	const dateMatch = dateText.match(/•\s*([^•]+?)\s*•/);
	if (!dateMatch) throw new Error(`Unable to parse date from text: ${dateText}`);

	const dateString = dateMatch[1].trim();
	const parsedDate = new Date(dateString);

	if (Number.isNaN(parsedDate.getTime())) {
		throw new Error(`Invalid date format: ${dateString}`);
	}

	return parsedDate;
}
