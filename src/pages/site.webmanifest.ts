import loadTailwindConfig from 'tailwindcss/loadConfig';

import { SITE_DESCRIPTION, SITE_TITLE } from '~/constants';

import type { APIRoute } from 'astro';
import type { Webmanifest } from 'astro-webmanifest';

export const prerender = true;

const tailwindConfig = loadTailwindConfig(
	new URL('../../tailwind.config.ts', import.meta.url).pathname,
);

export const GET: APIRoute = () => {
	return Response.json({
		// @ts-expect-error The loaded Tailwind CSS config does not infer types
		background_color: tailwindConfig.theme?.extend?.colors.gray[950],
		description: SITE_DESCRIPTION,
		display: 'standalone',
		lang: 'en',
		name: `${SITE_TITLE} ─ engineer`,
		short_name: SITE_TITLE,
		start_url: '/',
		// @ts-expect-error The loaded Tailwind CSS config does not infer types
		theme_color: tailwindConfig.theme?.extend?.colors.primary[500],
	} satisfies Webmanifest);
};
