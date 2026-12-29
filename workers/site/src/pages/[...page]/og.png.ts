import { render } from '@cf-wasm/og';
import type { VNode } from '@cf-wasm/og';
import site from '@nurodev/astro/site';
import { safeFetch } from '@nurodev/workers-utils/fetch';
import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { experimental_getFontFileURL, fontData } from 'astro:assets';
import { getCollection } from 'astro:content';

import avatar from '#/assets/avatar.jpg?inline';

export const prerender = true;

function draw(type: string, tw: string, children?: Array<VNode> | string): VNode {
	return {
		props: {
			children,
			tw,
		},
		type,
	};
}

function drawAvatar(tw: string): VNode {
	return {
		props: {
			src: avatar,
			tw: `shrink-0 rounded-full ${tw}`,
		},
		type: 'img',
	};
}

function drawFrame(tw: string, children: Array<VNode>): VNode {
	return {
		props: {
			children: [draw('div', `flex w-full flex-col justify-end ${tw}`, children)],
			style: {
				fontFamily: 'Inter',
			},
			tw: 'flex h-full w-full border-blue-600 border-b-[3rem] bg-white',
		},
		type: 'div',
	};
}

function drawHome(): VNode {
	return drawFrame('p-20 pb-25', [
		drawAvatar('mb-13 h-48 w-48'),
		draw(
			'h1',
			'mt-0 mb-5 font-bold text-7xl text-black',
			// Inter has no box-drawing characters.
			site.description.replaceAll('─', '-'),
		),
		draw('h2', 'mt-0 mb-0 font-medium text-3xl text-zinc-400', site.slogan),
	]);
}

function drawPost(title: string, description: string): VNode {
	return drawFrame('p-12 pr-16', [
		draw('h1', 'mt-0 mb-5 font-bold text-8xl text-gray-900', title),
		draw('div', 'flex items-center', [
			draw('p', 'my-4 grow text-4xl text-gray-400', description),
			draw('span', 'mx-8 h-full w-1 border-2 border-zinc-200'),
			drawAvatar('h-24 w-24'),
		]),
	]);
}

export const getStaticPaths = (async () => {
	const posts = await getCollection('posts');
	const paths: Array<{
		params: {
			page: string | undefined;
		};
		props: {
			image: VNode;
		};
	}> = [
		{
			params: {
				page: undefined,
			},
			props: {
				image: drawHome(),
			},
		},
	];

	for (const { data, id } of posts) {
		paths.push({
			params: {
				page: `posts/${id}`,
			},
			props: {
				image: drawPost(data.title, data.description),
			},
		});
	}

	return paths;
}) satisfies GetStaticPaths;

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = async ({ props, url }) => {
	const fonts = await Promise.all(
		([400, 500, 700] as const).map(async (weight) => {
			const font = fontData['--font-inter'].find(
				({ style, weight: name }) =>
					style === 'normal' && name === String(weight),
			);
			const file = await safeFetch(
				experimental_getFontFileURL(String(font?.src[0]?.url), url),
				{
					as: 'arrayBuffer',
				},
			);
			return {
				// oxlint-disable-next-line nurodev/result/no-unwrap -- This route is prerendered, so a missing font fails the build instead of shipping an image without it.
				data: file.unwrap(),
				name: 'Inter',
				style: 'normal' as const,
				weight,
			};
		}),
	);
	const png = await render(props.image, {
		fonts,
	}).asPng();

	return new Response(png.image);
};
