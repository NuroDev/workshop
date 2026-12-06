import { GoogleFont, ImageResponse } from '@cf-wasm/og/node';
import type { APIRoute } from 'astro';
import type { CollectionEntry } from 'astro:content';
import { getCollection, getEntry } from 'astro:content';

import { OGPost } from '#/components/OpenGraph/Post.tsx';
import { filterPosts } from '#/utils/content.ts';

export const prerender = true;

/**
 * Generates a prerendered OG image route for every published post, sorted newest-first.
 *
 * @returns One route entry per post, each carrying its `slug` param and the
 * post entry as props.
 */
export async function getStaticPaths(): Promise<
	Array<{
		params: { slug: string };
		props: CollectionEntry<'posts'>;
	}>
> {
	const posts = await getCollection(
		'posts',
		filterPosts({
			archived: true,
			draft: true,
		}),
	);

	return (
		posts
			// Sort by date
			.toSorted(
				(a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf(),
			)
			// Map to paths
			.map((props) => ({
				cacheKey: props.digest,
				params: { slug: props.id },
				props,
			}))
	);
}

type Post = CollectionEntry<'posts'>;

export const GET: APIRoute<Post> = async (context) => {
	if (!context.params.slug) return new Response('Post not found', { status: 404 });

	const post = await getEntry('posts', context.params.slug);
	if (!post) return new Response('Post not found', { status: 404 });

	return await ImageResponse.async(OGPost({ post }), {
		fonts: [
			new GoogleFont('Inter', { weight: 400 }),
			new GoogleFont('Inter', { weight: 700 }),
		],
		height: 630,
		width: 1200,
	});
};
