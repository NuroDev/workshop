import { GoogleFont, ImageResponse } from '@cf-wasm/og/node';
import type { APIRoute } from 'astro';
import type { CollectionEntry } from 'astro:content';
import { getCollection, getEntry } from 'astro:content';
import { OGPost } from '~/components/OpenGraph/Post';
import { filterPosts } from '~/utils/content';

export const prerender = true;

export async function getStaticPaths() {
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
			.sort((a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf())
			// Map to paths
			.map((props) => ({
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
