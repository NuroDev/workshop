import { initUntypeable } from 'untypeable';

import type { EventRegion, EventTier } from '#/constants.ts';

const u = initUntypeable();

export const router = u.router({
	'/:id': u
		.input<{
			id: string;
		}>()
		.output<Response>(),

	'/:id/:slug': u
		.input<{
			id: string;
			slug: string;
		}>()
		.output<Response>(),

	'/event/:id/:slug': u
		.input<{
			id: string;
			slug: string;
		}>()
		.output<Response>(),

	'/events': u
		.input<{
			page?: string;
			region?: EventRegion;
			tier?: EventTier;
		}>()
		.output<Response>(),

	'/matches': u
		.input<{
			page?: string;
		}>()
		.output<Response>(),

	'/matches/results': u
		.input<{
			page?: string;
		}>()
		.output<Response>(),
});

export type Router = typeof router;
