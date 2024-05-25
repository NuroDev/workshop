import avatarBase64 from '~/assets/avatar.jpg?base64';
import { SITE_TITLE } from '~/constants';

import type { APIContext } from 'astro';

interface OGHomeProps {
	context: APIContext;
}

export function OGHome(_props: OGHomeProps) {
	return (
		<div tw='w-full h-full flex flex-col justify-between bg-white p-8 border-l-[2rem] border-blue-600'>
			<div tw='w-full flex flex-col justify-end rounded-xl p-4 pr-8 grow'>
				<h1 tw='text-8xl font-bold text-gray-900'>Hello World</h1>
			</div>

			<hr tw='border-2 border-gray-200 mx-2' />

			<div tw='w-full flex items-center justify-start rounded-xl p-4'>
				<img
					alt='Avatar of the author of the post'
					src={avatarBase64}
					tw='w-16 h-16 rounded-full mr-6'
				/>

				<h1 tw='text-5xl font-bold text-gray-900'>{SITE_TITLE}</h1>
			</div>
		</div>
	);
}
