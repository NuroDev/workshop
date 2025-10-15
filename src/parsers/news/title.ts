import type { Element } from 'domhandler';

import type { SelectArticles } from '~/db/zod';
import { getChildren, getText } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments
export function getNewsTitleFromCard(el: Element): SelectArticles['title'] {
	const children = getChildren(el);
	if (!children.length) throw new Error('No child elements found in news card');

	const [contentDiv] = children;
	const titleChildren = getChildren(contentDiv);
	if (!titleChildren.length)
		throw new Error('No title element found in news card content');

	const [titleDiv] = titleChildren;
	const value = getText(titleDiv);
	return value.trim();
}
