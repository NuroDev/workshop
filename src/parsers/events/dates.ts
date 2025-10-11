import type { Element } from 'domhandler';

import type { SelectEvent } from '~/db/zod';
import { getText, querySelectorAll, removeChildren } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments
export function getDatesFromCard(el: Element): SelectEvent['dates'] {
	const dateEl = querySelectorAll(el, '.mod-dates');
	if (!dateEl.length) throw new Error('No `.mod-dates` element found in card');
	const value = getText(removeChildren(dateEl[0]));
	return value.trim();
}
