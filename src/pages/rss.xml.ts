import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';

import { SITE_DESCRIPTION, SITE_TITLE } from '~/constants';

import type { APIRoute } from 'astro';

import type { RSSFeedItem } from '~/types/rss';

export const prerender = true;

export const GET: APIRoute = async (context) => {
	const posts = await getCollection('notes');

	return rss({
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		site: context.site as URL,
		items: posts.map(
			(post): RSSFeedItem => ({
				description: post.data.description,
				lastBuildDate: post.data.lastModifiedAt,
				link: `/note/${post.slug}`,
				pubDate: post.data.publishedAt,
				title: post.data.title,
			}),
		),
	});
};
