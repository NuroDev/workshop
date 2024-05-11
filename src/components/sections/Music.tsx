import { Hammer } from 'lucide-preact';

import { DISCORD_ACCOUNT_ID } from '~/constants';
import { useLanyard } from '~/hooks/lanyard';

import type { JSX } from 'astro/jsx-runtime';

export function Music(): JSX.Element {
	const { loading, status } = useLanyard(DISCORD_ACCOUNT_ID);
	console.log({ loading, status });

	return (
		<section
			class='mt-10 min-h-24 rounded-xl border-2 border-gray-100 bg-white px-2 pb-2 dark:border-gray-900 dark:bg-gray-950'
			id='status'>
			<h3 class='-translate-y-3 mx-4 inline-flex transform-gpu items-center rounded-full border-2 border-gray-100 bg-white px-4 font-bold text-gray-600 text-sm dark:border-gray-800 dark:bg-gray-950 dark:text-white'>
				Music
			</h3>

			<div class='space-y-2 text-center'>
				<div class='space-y-1 py-8'>
					<Hammer class='mx-auto' />

					<h3 class='font-semibold text-gray-900 text-md dark:text-gray-200'>
						Coming Soon
					</h3>

					<p class='text-gray-400 text-sm dark:text-gray-600'>
						This section is still being worked on
					</p>
				</div>
			</div>
		</section>
	);
}
