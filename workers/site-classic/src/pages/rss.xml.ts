import rss from '@astrojs/rss';
import site from '@nurodev/astro/site';
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const prerender = true;

export const GET: APIRoute = async () => {
	const posts = await getCollection('posts', ({ data }) => !data.draft);
	const newestFirst = posts.toSorted(
		(a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf(),
	);

	return await rss({
		description: site.description,
		items: newestFirst.map(({ data, id }) => ({
			description: data.description,
			link: `/posts/${id}`,
			pubDate: data.publishedAt,
			title: data.title,
		})),
		site: site.url,
		title: site.title,
		// Readers identify a post by its link, so a new slash would show every post as unread.
		trailingSlash: false,
	});
};
