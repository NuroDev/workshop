import type { CollectionEntry } from 'astro:content';
import { getCollection, getEntry } from 'astro:content';
import type { APIRoute } from 'astro';
import { OGPost } from '~/components/OpenGraph/Post';
import { filterPosts } from '~/utils/content';
import { ImageResponse } from '~/utils/satori';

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
				params: { slug: props.slug },
				props,
			}))
	);
}

type Post = CollectionEntry<'posts'>;

export const GET: APIRoute<Post, Pick<Post, 'slug'>> = async (context) => {
	const post = await getEntry('posts', context.params.slug);
	if (!post) return new Response('Post not found', { status: 404 });

	return await ImageResponse(
		OGPost({
			context,
			post,
		}),
	);
};
