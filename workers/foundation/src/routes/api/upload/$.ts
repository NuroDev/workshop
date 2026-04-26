import { createFileRoute } from '@tanstack/react-router';
import { upload } from '~/lib/upload';

export const Route = createFileRoute('/api/upload/$')({
	server: {
		handlers: {
			POST: async ({ request }) => upload.fetch(request),
		},
	},
});
