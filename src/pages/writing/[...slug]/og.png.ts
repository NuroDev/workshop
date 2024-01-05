import { getCollection } from 'astro:content';
import { ImageResponse } from '@vercel/og';

import { NoteOG } from '~/components/og/Post';

import type { CollectionEntry } from 'astro:content';

export const prerender = true;

export async function getStaticPaths() {
	const posts = await getCollection('posts');

	return posts
		.filter((post) => (import.meta.env.PROD ? !post.data.draft : true))
		.map((post) => ({
			params: { slug: post.slug },
			props: { post },
		}));
}

interface Props {
	params: { slug: string };
	props: { post: CollectionEntry<'posts'> };
}

export async function GET({ props: { post } }: Props) {
	return new ImageResponse(NoteOG(post), {
		height: 600,
		width: 1200,
	});
}
