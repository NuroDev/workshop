import type { Element } from 'domhandler';

import type { SelectEvent } from '~/db/zod';
import { vlr } from '~/utils/client';
import { getAttribute } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments
export function getUrlFromCard(el: Element): SelectEvent['url'] {
	const href = getAttribute(el, 'href');

	// TODO(@nurodev): Add proper error handling
	if (!href) throw new Error('No `href` attribute found in event card');

	return new URL(href, vlr.index.$url()).href;
}
