import { imaxAdapter } from '~/adapters/imax';
import { ticketmasterAdapter } from '~/adapters/ticketmaster';
import type { StoreAdapter } from '~/adapters/types';
import type { SiteSlug } from '~/constants';

type Slug = (typeof SiteSlug)[keyof typeof SiteSlug];

export const adapters: Record<Slug, StoreAdapter> = {
	imax: imaxAdapter,
	ticketmaster: ticketmasterAdapter,
};

export function adapterFor(slug: Slug): StoreAdapter {
	return adapters[slug];
}
