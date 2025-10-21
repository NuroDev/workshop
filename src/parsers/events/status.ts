import type { Element } from 'domhandler';
import { z } from 'zod';

import type { SelectEvent } from '~/db/zod';
import { getText, querySelectorAll } from '~/utils/dom';

export const EventStatusEnum = z.enum(['upcoming', 'ongoing', 'completed']);

export type EventStatus = z.infer<typeof EventStatusEnum>;

// TODO(@nurodev): Add JSDoc comments
export function getEventStatusFromCard(el: Element): SelectEvent['status'] {
	const statusEl = querySelectorAll(el, '.event-item-desc-item-status');
	if (!statusEl.length)
		throw new Error('No `.event-item-desc-item-status` element found in card');

	const value = getText(statusEl[0]);
	const parsedValue = EventStatusEnum.safeParse(value.trim());
	if (!parsedValue.success) throw new Error(`Invalid event status value: ${value}`);

	return parsedValue.data;
}
