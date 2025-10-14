import type { Element } from 'domhandler';

import type { SelectEvent } from '~/db/zod';
import { getText, querySelectorAll } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments
export function getEventTitleFromCard(el: Element): SelectEvent['title'] {
	const titleEl = querySelectorAll(el, '.event-item-title');
	if (!titleEl.length) throw new Error('No `.event-item-title` element found in card');

	const value = getText(titleEl[0]);
	return value.trim();
}
