import avatarBase64 from '~/assets/avatar.jpg?base64';

import type { APIContext } from 'astro';
import { SITE_DESCRIPTION, SLOGAN } from '~/constants';

interface OGHomeProps {
	context: APIContext;
}

export function OGHome(_props: OGHomeProps) {
	return (
		<div tw='w-full h-full flex flex-col justify-between bg-white p-8 border-b-[3rem] border-blue-600'>
			<div tw='flex flex-col h-full rounded-xl'>
				<div tw='w-full flex flex-col justify-end rounded-xl p-4 pr-8 grow m-8'>
					<img
						alt='Avatar of the author of the post'
						src={avatarBase64}
						tw='w-48 h-48 rounded-full mb-8'
					/>

					<h1 tw='font-bold text-7xl text-black mb-0'>
						{SITE_DESCRIPTION.replaceAll('─', '-')}
					</h1>

					<h2 tw='font-medium text-3xl text-zinc-400'>
						{Array.isArray(SLOGAN) ? SLOGAN.join('') : SLOGAN}
					</h2>
				</div>
			</div>
		</div>
	);
}
