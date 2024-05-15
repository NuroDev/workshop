import { getCollection } from 'astro:content';
import rss from '@astrojs/rss';

import { SITE_DESCRIPTION, SITE_TITLE } from '~/constants';
import { filterPosts } from '~/utils/content';

import type { RSSFeedItem } from '@astrojs/rss';
import type { APIRoute } from 'astro';

export const prerender = true;

export const GET: APIRoute = async (context) => {
	const posts = await getCollection(
		'posts',
		filterPosts({
			archived: true,
		}),
	);

	return rss({
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		site: context.site as URL,
		items: posts
			.sort((a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf())
			.map(
				({ data: post, slug }): RSSFeedItem => ({
					description: post.description,
					link: new URL(`/posts/${slug}`, context.site).href,
					pubDate: post.publishedAt,
					title: post.title,
				}),
			),
	});
};
