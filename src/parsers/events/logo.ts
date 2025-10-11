import type { Element } from 'domhandler';

import type { SelectEvent } from '~/db/zod';
import { getAttribute, querySelector } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments
export function getLogoFromCard(el: Element): SelectEvent['logo'] {
	const imgEl = querySelector(el, '.event-item-thumb img');

	// TODO(@nurodev): Improve error handling
	if (!imgEl) throw new Error('No logo image found in card');

	const logoSrc = getAttribute(imgEl, 'src');

	// TODO(@nurodev): Improve error handling
	if (!logoSrc) throw new Error('Logo image has no `src` attribute');

	return logoSrc.startsWith('//') ? `https:${logoSrc}` : logoSrc;
}
