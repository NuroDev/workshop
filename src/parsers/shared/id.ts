import type { Element } from 'domhandler';

import type { SelectEvent } from '~/db/zod';
import { vlr } from '~/utils/client';
import { getAttribute } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments
export function getIdFromCard(el: Element): SelectEvent['id'] {
	const href = getAttribute(el, 'href');
	if (!href) throw new Error('No `href` attribute found on element');

	const url = new URL(href, vlr.index.$url());
	const pattern = new URLPattern('/event/:id/*', vlr.index.$url().href);

	const rawId = pattern.exec(url)?.pathname.groups.id ?? null;
	if (!rawId) throw new Error('No `id` found in URL');

	return Number.parseInt(rawId, 10);
}
