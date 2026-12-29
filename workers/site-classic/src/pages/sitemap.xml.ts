import site from '@nurodev/astro/site';
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const prerender = true;

export const GET: APIRoute = async () => {
	const posts = await getCollection('posts', ({ data }) => !data.draft);
	const paths = ['/', '/posts/', ...posts.map(({ id }) => `/posts/${id}/`)];
	const urls = paths.map((path) => `<url><loc>${site.url}${path}</loc></url>`);

	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`,
	);
};
