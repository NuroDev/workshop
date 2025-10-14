import type { Element } from 'domhandler';

import type { SelectEvent } from '~/db/zod';
import { getText, querySelector } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments
export function getEventPrizePoolFromCard(el: Element): SelectEvent['prize'] {
	const prizePoolElement = querySelector(el, '.event-item-inner .mod-prize');
	const rawPrizePool = prizePoolElement ? getText(prizePoolElement).trim() : null;

	if (!rawPrizePool || rawPrizePool === 'TBD') return null;

	const normalizedValue = rawPrizePool.replace(/[$,]/g, '');
	const parsedValue = Number.parseFloat(normalizedValue);

	return Number.isNaN(parsedValue) ? null : parsedValue;
}
