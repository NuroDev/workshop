import { initUntypeable } from 'untypeable';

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
			region?: string;
			tier?: string;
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
