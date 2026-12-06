import type { RSSFeedItem } from '@astrojs/rss';
import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { getCollection, render } from 'astro:content';

import { SITE_DESCRIPTION, SITE_TITLE } from '#/constants.ts';
import { filterPosts } from '#/utils/content.ts';

export const prerender = true;

export const GET: APIRoute = async (context) => {
	const posts = await getCollection(
		'posts',
		filterPosts({
			archived: true,
		}),
	);

	const lastModifiedAtMap = new Map<string, string | null>();
	await Promise.all(
		posts.map(async (post) => {
			const { remarkPluginFrontmatter } = await render(post);
			lastModifiedAtMap.set(
				post.id,
				(remarkPluginFrontmatter.lastModified as string | undefined) ?? null,
			);
		}),
	);

	return rss({
		description: SITE_DESCRIPTION,
		items: posts
			.toSorted(
				(a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf(),
			)
			.map((post): RSSFeedItem => {
				const lastModifiedAt = lastModifiedAtMap.get(post.id);

				return {
					// TODO(@nurodev): Remove once `@astrojs/rss` supports `lastBuildDate`
					customData: lastModifiedAt
						? `<lastBuildDate>${lastModifiedAt}</lastBuildDate>`
						: undefined,
					description: post.data.description,
					link: new URL(`/posts/${post.id}`, context.site).href,
					pubDate: post.data.publishedAt,
					title: post.data.title,
				};
			}),
		site: context.site as URL,
		title: SITE_TITLE,
	});
};
