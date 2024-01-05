import { SITE_TITLE } from '~/constants';

import type { CollectionEntry } from 'astro:content';

interface NoteOGProps extends CollectionEntry<'posts'> {}

export const NoteOG = ({ data: post }: NoteOGProps) => (
	<div tw='w-full h-full flex items-center justify-center relative px-22 bg-white'>
		<div tw='w-[200px] h-[200px] flex rounded-3xl overflow-hidden'></div>

		<div tw='absolute left-8 bottom-8 flex items-center'>
			<div tw='text-primary-500 text-3xl'>{SITE_TITLE}</div>
		</div>
	</div>
);
