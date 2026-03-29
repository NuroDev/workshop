import type { APIRoute } from 'astro';
import type { Webmanifest } from 'astro-webmanifest';
import { SITE_DESCRIPTION, SITE_TITLE } from '~/constants';

export const prerender = true;

// Note: We cannot currently load the colors from the Tailwind CSS config
// because it the `tailwindcss/loadConfig` relies entirely on Node.js which
// is not compatible with the Cloudflare environment.
export const GET: APIRoute = () =>
	Response.json({
		background_color: '#ffffff',
		description: SITE_DESCRIPTION,
		display: 'standalone',
		lang: 'en',
		name: `${SITE_TITLE} ─ engineer`,
		short_name: SITE_TITLE,
		start_url: '/',
		theme_color: '#ffffff',
	} satisfies Webmanifest);
