import type { Element } from 'domhandler';

import type { SelectEvent } from '~/db/zod';
import { getAttribute, querySelector } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments
export function getEventLogoFromCard(el: Element): SelectEvent['logo'] {
	const imgEl = querySelector(el, '.event-item-thumb img');

	// TODO(@nurodev): Improve error handling
	if (!imgEl) throw new Error('No logo image found in card');

	const logoSrc = getAttribute(imgEl, 'src');

	// TODO(@nurodev): Improve error handling
	if (!logoSrc) throw new Error('Logo image has no `src` attribute');

	// Handle protocol-relative URLs (//owcdn.net/...)
	if (logoSrc.startsWith('//')) return `https:${logoSrc}`;

	// Handle relative paths (/img/vlr/tmp/vlr.png)
	if (logoSrc.startsWith('/')) return `https://www.vlr.gg${logoSrc}`;

	// Return absolute URLs as-is
	return logoSrc;
}
