import { getImage } from 'astro:assets';
import { getCollection, getEntry } from 'astro:content';

import avatarAsset from '~/assets/avatar.jpg';
import { OGPost } from '~/components/OpenGraph/Post';
import { filterPosts } from '~/utils/content';
import { ImageResponse } from '~/utils/satori';

import type { CollectionEntry } from 'astro:content';
import type { APIRoute } from 'astro';

export const prerender = true;

export async function getStaticPaths() {
	const posts = await getCollection(
		'posts',
		filterPosts({
			archived: true,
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
	const [post, avatar] = await Promise.all([
		getEntry('posts', context.params.slug),
		getImage({ src: avatarAsset }),
	]);

	return await ImageResponse(
		OGPost({
			avatarSrc: new URL(avatar.src, context.site).href,
			context,
			post,
		}),
	);
};
