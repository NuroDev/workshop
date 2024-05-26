import avatarBase64 from '~/assets/avatar.jpg?base64';

import type { CollectionEntry } from 'astro:content';
import type { APIContext } from 'astro';

interface OGPostProps {
	context: APIContext;
	post: CollectionEntry<'posts'>;
}

export function OGPost({ post }: OGPostProps) {
	return (
		<div tw='w-full h-full flex flex-col justify-between bg-white p-8 border-b-[3rem] border-blue-600'>
			<div tw='w-full flex flex-col justify-end rounded-xl p-4 pr-8 grow'>
				<h1 tw='text-8xl font-bold text-gray-900'>{post.data.title}</h1>

				<div tw='flex items-center'>
					<p tw='text-4xl text-gray-400 grow'>{post.data.description}</p>

					<span tw='w-1 h-full border-2 border-zinc-200 mx-8' />

					<img
						alt='Avatar of the author of the post'
						src={avatarBase64}
						tw='w-24 h-24 rounded-full'
					/>
				</div>
			</div>
		</div>
	);
}
