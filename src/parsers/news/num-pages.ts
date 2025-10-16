import { vlr } from '~/utils/client';
import { getText, parseHtml, querySelectorAll } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments
export async function getTotalNumNewsPages(): Promise<number> {
	const response = await vlr.news.$get({ query: {} });
	const rawHtml = await response.text();
	const html = parseHtml(rawHtml);

	const pagesContainer = querySelectorAll(html, '.action-container-pages a');
	const lastPage = pagesContainer[pagesContainer.length - 1];
	const pageText = getText(lastPage);
	return Number.parseInt(pageText, 10);
}
