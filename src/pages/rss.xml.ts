import { execSync } from 'node:child_process';

import { getCollection } from 'astro:content';
import rss from '@astrojs/rss';

import { SITE_DESCRIPTION, SITE_TITLE } from '~/constants';

import type { APIRoute } from 'astro';

import type { RSSFeedItem } from '~/types/rss';

export const prerender = true;

export const GET: APIRoute = async (context) => {
	const posts = await getCollection('posts');

	return rss({
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		site: context.site as URL,
		items: posts.map((post): RSSFeedItem => {
			const filePath = new URL(
				`../../src/content/posts/${post.id}`,
				import.meta.url,
			);
			const lastModifiedAt = new Date(
				execSync(
					`git log -1 --pretty="format:%cI" "${filePath.pathname}"`,
				).toString(),
			);

			return {
				description: post.data.description,
				lastBuildDate: lastModifiedAt,
				link: `/writing/${post.slug}`,
				pubDate: post.data.publishedAt,
				title: post.data.title,
			};
		}),
	});
};
