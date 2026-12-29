import site from '@nurodev/astro/site';
import type { APIRoute } from 'astro';

export const prerender = true;

export const GET: APIRoute = () =>
	Response.json({
		background_color: '#ffffff',
		description: site.description,
		display: 'standalone',
		lang: 'en',
		name: `${site.title} ─ engineer`,
		short_name: site.title,
		start_url: '/',
		theme_color: '#ffffff',
	});
