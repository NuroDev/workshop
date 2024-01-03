import { getCollection } from 'astro:content';
import { ImageResponse } from '@vercel/og';

import { NoteOG } from '~/components/og/Note';

import type { CollectionEntry } from 'astro:content';

export const prerender = true;

export async function getStaticPaths() {
	const notes = await getCollection('notes');

	return notes
		.filter((note) => (import.meta.env.PROD ? !note.data.draft : true))
		.map((post) => ({
			params: { slug: post.slug },
			props: { post },
		}));
}

interface Props {
	params: { slug: string };
	props: { post: CollectionEntry<'notes'> };
}

export async function GET({ props: { post } }: Props) {
	return new ImageResponse(NoteOG(post), {
		height: 600,
		width: 1200,
	});
}
