import { createFileRoute } from '@tanstack/react-router';
import { paykit } from '~/lib/billing';

export const Route = createFileRoute('/api/billing/$')({
	server: {
		handlers: {
			GET: async ({ request }) => paykit.handler(request),
			POST: async ({ request }) => paykit.handler(request),
		},
	},
});
