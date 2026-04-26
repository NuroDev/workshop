import { createFileRoute } from '@tanstack/react-router';
import { exports } from 'cloudflare:workers';

export const Route = createFileRoute('/api/v1/$')({
	server: {
		handlers: {
			ANY: ({ request }) => exports.ApiWorker.fetch(request),
		},
	},
});
