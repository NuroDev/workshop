import avatarBase64 from '~/assets/avatar.jpg?base64';

import type { APIContext } from 'astro';

interface OGHomeProps {
	context: APIContext;
}

export function OGHome(_props: OGHomeProps) {
	return (
		<div tw='w-full h-full flex flex-col justify-between bg-white p-8 border-l-[2rem] border-blue-600'>
			<div tw='flex flex-col h-full rounded-xl'>
				<div tw='w-full flex flex-col justify-end rounded-xl p-4 pr-8 grow m-8'>
					<img
						alt='Avatar of the author of the post'
						src={avatarBase64}
						tw='w-48 h-48 rounded-full mb-8'
					/>

					<h1 tw='font-bold text-7xl text-black mb-0'>
						Hey, I'm Ben - an engineer
					</h1>

					<h2 tw='font-medium text-3xl text-gray-400'>
						Crafting unique & beautiful experiences, one line of code at a
						time.
					</h2>
				</div>
			</div>
		</div>
	);
}
