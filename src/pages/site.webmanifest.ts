import { SITE_DESCRIPTION, SITE_TITLE } from '~/constants';

import type { APIRoute } from 'astro';
import type { Webmanifest } from 'astro-webmanifest';

export const prerender = true;

// Note: We cannot currently load the colors from the Tailwind CSS config
// because it the `tailwindcss/loadConfig` relies entirely on Node.js which
// is not compatible with the Cloudflare environment.
export const GET: APIRoute = () => {
	return Response.json({
		// TODO(@nurodev): Load dynamically from Tailwind CSS config
		background_color: '#09090b',
		description: SITE_DESCRIPTION,
		display: 'standalone',
		lang: 'en',
		name: `${SITE_TITLE} ─ engineer`,
		short_name: SITE_TITLE,
		start_url: '/',
		// TODO(@nurodev): Load dynamically from Tailwind CSS config
		theme_color: '#3b82f6',
	} satisfies Webmanifest);
};
